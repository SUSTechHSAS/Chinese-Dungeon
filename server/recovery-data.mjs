import { createHash } from 'node:crypto';
import { cloneHostData } from '../src/features/network/host-state-data.js';
import {
  readHostCheckpoint,
  checkpointEngineIsObserver,
  checkpointOtherActors,
} from '../src/persistence/host-checkpoint.js';
import { readHostProtocolLedger } from '../src/persistence/host-protocol-ledger.js';

export const RECOVERY_ROOM_FORMAT = 'chinese-dungeon-server-recovery-room';
export const RECOVERY_MANIFEST_FORMAT = 'chinese-dungeon-server-recovery-manifest';
export const RECOVERY_MANIFEST_KEY = 'chinese-dungeon-server-manifest-v1';
export const RECOVERY_MAX_BYTES = 64 * 1024 * 1024;
const namespacePattern = /^\/[\w-]{0,40}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const storeIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}-[0-9a-f]{64}$/;
const hashPattern = /^[0-9a-f]{64}$/;
const hostLimitNames = new Set([
  'maxClients',
  'maxQueue',
  'maxRemembered',
  'maxLog',
  'maxLogBytes',
  'actionsPerSecond',
  'actionBurst',
  'maxBatch',
]);
const failure = (code = 'INVALID_RECOVERY_DATA') => Object.assign(new Error(code), { code });
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const identity = (value) => typeof value === 'string' && value.trim().length > 0 && value.length <= 256;
const namespace = (value) => typeof value === 'string' && namespacePattern.test(value);
const shape = (value, keys) =>
  value &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key));
const check = (value, code) => {
  if (!value) throw failure(code);
};
const inert = (value, maxBytes = 1024 * 1024) => {
  try {
    return cloneHostData(value, { maxBytes, maxNodes: 100000, maxDepth: 64 });
  } catch {
    throw failure();
  }
};
const parse = (serialized, maxBytes = RECOVERY_MAX_BYTES) => {
  check(
    typeof serialized === 'string' &&
      serialized.length <= maxBytes &&
      Buffer.byteLength(serialized, 'utf8') <= maxBytes,
    'RECOVERY_SIZE_LIMIT',
  );
  try {
    return JSON.parse(serialized);
  } catch {
    throw failure();
  }
};

function readBindings(input, maxClients = 64) {
  check(Array.isArray(input) && input.length <= maxClients, 'INVALID_RECOVERY_BINDINGS');
  const connections = new Set(),
    actors = new Set();
  for (const binding of input) {
    check(
      shape(binding, ['connection', 'actorId']) &&
        identity(binding.connection) &&
        identity(binding.actorId) &&
        !connections.has(binding.connection) &&
        !actors.has(binding.actorId),
      'INVALID_RECOVERY_BINDINGS',
    );
    connections.add(binding.connection);
    actors.add(binding.actorId);
  }
  return input;
}

/** Only logical identities are persistent. A transport epoch, instance or output-credit ID is not. */
export function recoveryBindingDigest({ checkpointId, namespace: roomKey, revision, bindings }) {
  check(
    typeof checkpointId === 'string' &&
      uuidPattern.test(checkpointId) &&
      namespace(roomKey) &&
      counter(revision),
    'INVALID_RECOVERY_BINDINGS',
  );
  const data = readBindings(inert(bindings), 4096).map(({ connection, actorId }) => [connection, actorId]);
  data.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return createHash('sha256')
    .update('chinese-dungeon-recovery-bindings-v1\0')
    .update(JSON.stringify([checkpointId, roomKey, revision, data]))
    .digest('hex');
}

export function readRecoveryLocator(value) {
  const data = inert(value, 8192);
  check(
    shape(data, ['directory', 'roomKey', 'checkpointId']) &&
      typeof data.directory === 'string' &&
      data.directory.length > 0 &&
      data.directory.length <= 4096 &&
      !data.directory.includes('\0') &&
      namespace(data.roomKey) &&
      typeof data.checkpointId === 'string' &&
      storeIdPattern.test(data.checkpointId),
    'INVALID_RECOVERY_LOCATOR',
  );
  return Object.freeze(data);
}

export function readRecoveryPlan(value) {
  const data = inert(value);
  check(
    shape(data, ['checkpointId', 'namespace', 'revision', 'bindingDigest', 'count', 'bindings']) &&
      typeof data.checkpointId === 'string' &&
      uuidPattern.test(data.checkpointId) &&
      namespace(data.namespace) &&
      counter(data.revision) &&
      counter(data.count) &&
      typeof data.bindingDigest === 'string' &&
      hashPattern.test(data.bindingDigest),
    'INVALID_RECOVERY_PLAN',
  );
  readBindings(data.bindings, 4096);
  check(
    data.count === data.bindings.length && recoveryBindingDigest(data) === data.bindingDigest,
    'RECOVERY_BINDING_MISMATCH',
  );
  // cloneHostData has already deeply frozen this inert plan.
  return Object.freeze(data);
}

export function readCheckpointRequest(value) {
  const data = inert(value, 8192);
  check(
    shape(data, ['directory', 'roomKey', 'checkpointId', 'capturedAt']) &&
      typeof data.directory === 'string' &&
      data.directory.length > 0 &&
      data.directory.length <= 4096 &&
      !data.directory.includes('\0') &&
      namespace(data.roomKey) &&
      typeof data.checkpointId === 'string' &&
      uuidPattern.test(data.checkpointId) &&
      counter(data.capturedAt),
    'INVALID_CHECKPOINT_REQUEST',
  );
  return Object.freeze(data);
}

/** One room's world, settled first-outcome ledger and real-body bindings have a single digest. */
export function readRecoveryRoom(serialized) {
  return validateRecoveryRoom(parse(serialized));
}

function validateRecoveryRoom(data) {
  check(
    shape(data, [
      'format',
      'version',
      'checkpointId',
      'namespace',
      'capturedAt',
      'world',
      'ledger',
      'bindings',
      'bindingDigest',
    ]) &&
      data.format === RECOVERY_ROOM_FORMAT &&
      data.version === 1 &&
      typeof data.checkpointId === 'string' &&
      uuidPattern.test(data.checkpointId) &&
      namespace(data.namespace) &&
      counter(data.capturedAt),
    'INVALID_RECOVERY_ROOM',
  );
  let world, ledger;
  try {
    world = readHostCheckpoint(JSON.stringify(data.world));
    ledger = readHostProtocolLedger(data.ledger, { maxClients: 4096, maxRemembered: 100000 });
  } catch {
    throw failure('INVALID_RECOVERY_ROOM');
  }
  check(checkpointEngineIsObserver(world), 'RECOVERY_REQUIRES_OBSERVER');
  readBindings(data.bindings, 4096);
  const bodies = checkpointOtherActors(world).map(({ id }) => id),
    bound = new Set(data.bindings.map(({ actorId }) => actorId));
  check(
    bodies.length === bound.size &&
      bodies.every((id) => bound.has(id)) &&
      ledger.actors.length === bound.size &&
      ledger.actors.every(({ actorId }) => bound.has(actorId)),
    'RECOVERY_BODY_MISMATCH',
  );
  check(
    typeof data.bindingDigest === 'string' &&
      hashPattern.test(data.bindingDigest) &&
      recoveryBindingDigest({ ...data, revision: ledger.revision }) === data.bindingDigest,
    'RECOVERY_BINDING_MISMATCH',
  );
  data.world = world;
  data.ledger = ledger;
  return data;
}

export function prepareRecoveryRoom({
  checkpointId,
  namespace: roomKey,
  capturedAt,
  world,
  ledger,
  bindings,
}) {
  const value = {
    format: RECOVERY_ROOM_FORMAT,
    version: 1,
    checkpointId,
    namespace: roomKey,
    capturedAt,
    world: typeof world === 'string' ? JSON.parse(world) : world,
    ledger,
    bindings,
    bindingDigest: recoveryBindingDigest({
      checkpointId,
      namespace: roomKey,
      revision: ledger.revision,
      bindings,
    }),
  };
  const serialized = JSON.stringify(value);
  const { bindingDigest } = readRecoveryRoom(serialized);
  return { serialized, bindingDigest };
}

export function serializeRecoveryRoom(value) {
  return prepareRecoveryRoom(value).serialized;
}

function readSessionData(data) {
  check(
    shape(data, [
      'connection',
      'namespace',
      'playerId',
      'tokenDigest',
      'expiresAt',
      'resumeTokens',
      'resumeAt',
    ]) &&
      identity(data.connection) &&
      namespace(data.namespace) &&
      identity(data.playerId) &&
      typeof data.tokenDigest === 'string' &&
      hashPattern.test(data.tokenDigest) &&
      counter(data.expiresAt) &&
      data.expiresAt > 0 &&
      Number.isFinite(data.resumeTokens) &&
      data.resumeTokens >= 0 &&
      data.resumeTokens <= 8 &&
      counter(data.resumeAt),
    'INVALID_RECOVERY_SESSION',
  );
}

export function readRecoveryManifest(serialized) {
  const data = inert(parse(serialized, 1024 * 1024));
  check(
    shape(data, [
      'format',
      'version',
      'checkpointId',
      'capturedAt',
      'seed',
      'nativeOptions',
      'roomLimits',
      'rooms',
      'sessions',
      ...(data?.version === 2 ? ['persistentNames'] : []),
    ]) &&
      data.format === RECOVERY_MANIFEST_FORMAT &&
      (data.version === 1 || (data.version === 2 && data.persistentNames === true)) &&
      typeof data.checkpointId === 'string' &&
      uuidPattern.test(data.checkpointId) &&
      counter(data.capturedAt) &&
      (data.seed === null ||
        (typeof data.seed === 'string' && data.seed.trim() && data.seed.length <= 128)) &&
      Array.isArray(data.rooms) &&
      data.rooms.length <= 4096 &&
      Array.isArray(data.sessions) &&
      data.sessions.length <= 100000,
    'INVALID_RECOVERY_MANIFEST',
  );
  check(
    data.nativeOptions &&
      typeof data.nativeOptions === 'object' &&
      !Array.isArray(data.nativeOptions) &&
      Object.keys(data.nativeOptions).every((key) =>
        ['width', 'height', 'platformLimits', 'turnMode', 'tickIntervalMs'].includes(key),
      ),
    'INVALID_RECOVERY_MANIFEST',
  );
  check(
    data.roomLimits &&
      typeof data.roomLimits === 'object' &&
      !Array.isArray(data.roomLimits) &&
      Object.entries(data.roomLimits).every(
        ([key, value]) =>
          hostLimitNames.has(key) &&
          Number.isSafeInteger(value) &&
          value > 0 &&
          value <= (key.endsWith('Bytes') ? RECOVERY_MAX_BYTES : 100000),
      ),
    'INVALID_RECOVERY_MANIFEST',
  );
  const rooms = new Map(),
    connections = new Set(),
    tokens = new Set(),
    actorIds = new Map();
  for (const entry of data.rooms) {
    check(
      shape(entry, ['namespace', 'id', 'bindingDigest', 'count', 'revision']) &&
        namespace(entry.namespace) &&
        !rooms.has(entry.namespace) &&
        typeof entry.id === 'string' &&
        storeIdPattern.test(entry.id) &&
        typeof entry.bindingDigest === 'string' &&
        hashPattern.test(entry.bindingDigest) &&
        counter(entry.count) &&
        counter(entry.revision),
      'INVALID_RECOVERY_MANIFEST',
    );
    rooms.set(entry.namespace, entry);
    actorIds.set(entry.namespace, new Set());
  }
  for (const session of data.sessions) {
    readSessionData(session);
    const actors = actorIds.get(session.namespace);
    check(
      actors &&
        !actors.has(session.playerId) &&
        !connections.has(session.connection) &&
        !tokens.has(session.tokenDigest),
      'RECOVERY_SESSION_MISMATCH',
    );
    actors.add(session.playerId);
    connections.add(session.connection);
    tokens.add(session.tokenDigest);
  }
  for (const entry of data.rooms) {
    const bindings = data.sessions
      .filter(({ namespace: name }) => name === entry.namespace)
      .map(({ connection, playerId }) => ({ connection, actorId: playerId }));
    check(
      entry.count === bindings.length &&
        recoveryBindingDigest({
          checkpointId: data.checkpointId,
          namespace: entry.namespace,
          revision: entry.revision,
          bindings,
        }) === entry.bindingDigest,
      'RECOVERY_SESSION_MISMATCH',
    );
  }
  return data;
}

export function serializeRecoveryManifest(value) {
  const { persistentNames = false, ...content } = value;
  check(typeof persistentNames === 'boolean', 'INVALID_RECOVERY_MANIFEST');
  const serialized = JSON.stringify({
    format: RECOVERY_MANIFEST_FORMAT,
    version: persistentNames ? 2 : 1,
    ...content,
    ...(persistentNames ? { persistentNames: true } : {}),
  });
  readRecoveryManifest(serialized);
  return serialized;
}

/** Called by the private store; never accepts a network packet or silently substitutes a new world. */
export function validateRecoveryRecord(serialized, roomKey) {
  if (roomKey === RECOVERY_MANIFEST_KEY) return readRecoveryManifest(serialized);
  const data = parse(serialized);
  check(data?.format === RECOVERY_ROOM_FORMAT && data.namespace === roomKey, 'RECOVERY_ROOM_MISMATCH');
  return validateRecoveryRoom(data);
}

export async function loadRecoveryRoom(value) {
  const locator = readRecoveryLocator(value);
  const { createRecoveryStore } = await import('./checkpoint-store.mjs');
  const store = await createRecoveryStore({ directory: locator.directory });
  try {
    return await store.read({ roomKey: locator.roomKey, id: locator.checkpointId }, { parsed: true });
  } finally {
    await store.close();
  }
}
