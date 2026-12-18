import { readRecoveryLocator, readRecoveryPlan, recoveryBindingDigest } from './recovery-data.mjs';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const storeId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}-[0-9a-f]{64}$/;
const digest = /^[0-9a-f]{64}$/;
const failure = (code) => Object.assign(new Error(code), { code });
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const identity = (value) => typeof value === 'string' && !!value.trim() && value.length <= 256;
const namespace = (value) => typeof value === 'string' && /^\/[\w-]{0,40}$/.test(value);
const uuidValue = (value) => typeof value === 'string' && uuid.test(value);
const digestValue = (value) => typeof value === 'string' && digest.test(value);
const storeValue = (value) => typeof value === 'string' && storeId.test(value);

function record(value, fields, code) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw failure(code);
  const prototype = Object.getPrototypeOf(value);
  const keys = Reflect.ownKeys(value);
  if (
    (prototype !== Object.prototype && prototype !== null) ||
    keys.length !== fields.length ||
    !keys.every((key) => fields.includes(key))
  )
    throw failure(code);
  const result = {};
  for (const field of fields) {
    const descriptor = Object.getOwnPropertyDescriptor(value, field);
    if (!descriptor || !Object.hasOwn(descriptor, 'value')) throw failure(code);
    result[field] = descriptor.value;
  }
  return result;
}

function peerLimit(value) {
  if (!Number.isSafeInteger(value) || value < 1 || value > 4096) throw failure('INVALID_WORKER_PEER_LIMIT');
  return value;
}

/** Runtime-only epochs: no saved transport/output credit or old worker identity is imported. */
export function createWorkerPeerBootstrap({ recovery = null, recoveryPlan = null, maxPeers = 64 } = {}) {
  peerLimit(maxPeers);
  if (recovery === null && recoveryPlan === null)
    return Object.freeze({
      recovery: null,
      recoveryPlan: null,
      recoveryPeers: Object.freeze([]),
      summary: null,
    });
  if (recovery === null || recoveryPlan === null) throw failure('WORKER_RECOVERY_PLAN_REQUIRED');
  const locator = readRecoveryLocator(recovery);
  const plan = readRecoveryPlan(recoveryPlan);
  if (
    !uuidValue(plan.checkpointId) ||
    !namespace(plan.namespace) ||
    plan.namespace !== locator.roomKey ||
    !counter(plan.revision) ||
    !digestValue(plan.bindingDigest) ||
    !counter(plan.count) ||
    !Array.isArray(plan.bindings) ||
    plan.count !== plan.bindings.length ||
    plan.count > maxPeers
  )
    throw failure('WORKER_RECOVERY_PLAN_MISMATCH');
  const connections = new Set(),
    actors = new Set();
  const bindings = plan.bindings.map((entry) => {
    const row = record(entry, ['connection', 'actorId'], 'INVALID_WORKER_RECOVERY_BINDING');
    if (
      !identity(row.connection) ||
      !identity(row.actorId) ||
      connections.has(row.connection) ||
      actors.has(row.actorId)
    )
      throw failure('INVALID_WORKER_RECOVERY_BINDING');
    connections.add(row.connection);
    actors.add(row.actorId);
    return Object.freeze(row);
  });
  const expected = recoveryBindingDigest({
    checkpointId: plan.checkpointId,
    namespace: plan.namespace,
    revision: plan.revision,
    bindings,
  });
  if (expected !== plan.bindingDigest) throw failure('WORKER_RECOVERY_PLAN_MISMATCH');
  const normalized = Object.freeze({ ...plan, bindings: Object.freeze(bindings) });
  const recoveryPeers = Object.freeze(
    bindings.map((row, index) => Object.freeze({ ...row, epoch: index + 1 })),
  );
  const summary = Object.freeze({
    checkpointId: plan.checkpointId,
    bindingDigest: plan.bindingDigest,
    count: plan.count,
    revision: plan.revision,
  });
  return Object.freeze({ recovery: locator, recoveryPlan: normalized, recoveryPeers, summary });
}

/** Independently check the parent's small epoch plan against the worker's locally read recovery. */
export function verifyWorkerPeerBootstrap({ recovery, recoveryPlan, recoveryPeers }, saved, maxPeers = 64) {
  const bootstrap = createWorkerPeerBootstrap({ recovery, recoveryPlan, maxPeers });
  if (!Array.isArray(recoveryPeers) || recoveryPeers.length !== bootstrap.recoveryPeers.length)
    throw failure('WORKER_RECOVERY_PEERS_MISMATCH');
  for (let index = 0; index < recoveryPeers.length; index++) {
    const row = record(
      recoveryPeers[index],
      ['connection', 'actorId', 'epoch'],
      'INVALID_WORKER_RECOVERY_PEER',
    );
    const expected = bootstrap.recoveryPeers[index];
    if (row.connection !== expected.connection || row.actorId !== expected.actorId || row.epoch !== index + 1)
      throw failure('WORKER_RECOVERY_PEERS_MISMATCH');
  }
  if (bootstrap.recovery === null) {
    if (saved !== null) throw failure('WORKER_RECOVERY_PLAN_MISMATCH');
    return bootstrap;
  }
  if (!saved || !saved.ledger) throw failure('WORKER_RECOVERY_PLAN_MISMATCH');
  const loaded = createWorkerPeerBootstrap({
    recovery: bootstrap.recovery,
    recoveryPlan: {
      checkpointId: saved.checkpointId,
      namespace: saved.namespace,
      revision: saved.ledger.revision,
      bindingDigest: saved.bindingDigest,
      count: saved.bindings?.length,
      bindings: saved.bindings,
    },
    maxPeers,
  });
  readWorkerRecoverySummary(loaded.summary, bootstrap.summary);
  const rows = new Map(loaded.recoveryPeers.map((row) => [row.connection, row.actorId]));
  if (bootstrap.recoveryPeers.some((row) => rows.get(row.connection) !== row.actorId))
    throw failure('WORKER_RECOVERY_PEERS_MISMATCH');
  return bootstrap;
}

export function readWorkerRecoverySummary(value, expected, maxPeers = 4096) {
  if (expected === null) {
    if (value !== null && value !== undefined) throw failure('WORKER_RECOVERY_SUMMARY_MISMATCH');
    return null;
  }
  const result = record(
    value,
    ['checkpointId', 'bindingDigest', 'count', 'revision'],
    'INVALID_WORKER_RECOVERY_SUMMARY',
  );
  if (
    !uuidValue(result.checkpointId) ||
    !digestValue(result.bindingDigest) ||
    !counter(result.count) ||
    result.count > peerLimit(maxPeers) ||
    !counter(result.revision) ||
    Object.keys(result).some((key) => result[key] !== expected[key])
  )
    throw failure('WORKER_RECOVERY_SUMMARY_MISMATCH');
  return Object.freeze(result);
}

export function readWorkerCheckpointRequest(value) {
  const result = record(
    value,
    ['directory', 'roomKey', 'checkpointId', 'capturedAt'],
    'INVALID_WORKER_CHECKPOINT_REQUEST',
  );
  if (
    typeof result.directory !== 'string' ||
    !result.directory ||
    result.directory.length > 4096 ||
    result.directory.includes('\0') ||
    !namespace(result.roomKey) ||
    !uuidValue(result.checkpointId) ||
    !counter(result.capturedAt)
  )
    throw failure('INVALID_WORKER_CHECKPOINT_REQUEST');
  return Object.freeze(result);
}

export function readWorkerCheckpointReceipt(value, request, maxPeers = 4096) {
  const result = record(
    value,
    ['checkpointId', 'roomKey', 'id', 'bindingDigest', 'count', 'revision'],
    'INVALID_WORKER_CHECKPOINT_RECEIPT',
  );
  if (
    !uuidValue(result.checkpointId) ||
    !namespace(result.roomKey) ||
    !storeValue(result.id) ||
    !digestValue(result.bindingDigest) ||
    !counter(result.count) ||
    result.count > peerLimit(maxPeers) ||
    !counter(result.revision) ||
    (request && (result.checkpointId !== request.checkpointId || result.roomKey !== request.roomKey))
  )
    throw failure('INVALID_WORKER_CHECKPOINT_RECEIPT');
  return Object.freeze(result);
}

export function readWorkerCheckpointRelease(value, checkpointId) {
  const result = record(value, ['checkpointId', 'released'], 'INVALID_WORKER_CHECKPOINT_RELEASE');
  if (!uuidValue(result.checkpointId) || result.checkpointId !== checkpointId || result.released !== true)
    throw failure('INVALID_WORKER_CHECKPOINT_RELEASE');
  return Object.freeze(result);
}

export function isWorkerCheckpointId(value) {
  return uuidValue(value);
}
