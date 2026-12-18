import { isWorldActor } from './actor-rules.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { isWorldActorPresent } from './world-actor-presence.js';
import { isTeamRecoveryConfirmData, isTeamRecoveryView } from '../features/network/team-recovery-state.js';

const authorities = new WeakMap();
const generations = new WeakMap();
const MAX_ACTORS = 64;
const kinds = Object.freeze(['teamRecovery', 'teamRestart']);
const isKind = (value) => kinds.includes(value);
const ownKeys = (value, keys) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return false;
  const descriptors = Object.getOwnPropertyDescriptors(value);
  return (
    Reflect.ownKeys(descriptors).length === keys.length &&
    keys.every((key) => {
      const descriptor = descriptors[key];
      return descriptor && Object.hasOwn(descriptor, 'value') && descriptor.enumerable;
    })
  );
};
const positive = (value) => Number.isSafeInteger(value) && value > 0;
const text = (value) => typeof value === 'string' && value.length > 0 && value.length <= 256;
const reject = (code) => ({ ok: false, used: false, code });
const checkpointError = (message) =>
  Object.assign(new TypeError('Host checkpoint: team recovery ' + message), {
    code: 'CHECKPOINT_TEAM_RECOVERY_STATE',
  });
const identityKeys = [
  'attributes',
  'position',
  'inventory',
  'equipment',
  'initialAttributes',
  'permanentBuffs',
];

function current(binding) {
  const { runtime } = binding;
  return (
    binding.active &&
    authorities.get(runtime) === binding &&
    !binding.host.closed &&
    !runtime.disposed &&
    !runtime.state.network?.联机模式 &&
    runtime.state === binding.state &&
    runtime.players === binding.directory &&
    runtime.types === binding.types &&
    runtime.rules === binding.rules &&
    runtime.platform === binding.platform
  );
}

function bodies(binding) {
  return binding.directory.list().filter((actor) => isWorldActor(binding.runtime, actor));
}

function voters(binding, phase) {
  return phase.sides.filter((side) => isWorldActorPresent(binding.runtime, side.actor));
}

function allowed(runtime, kind = 'teamRecovery') {
  const game = runtime.state.game;
  return (
    isKind(kind) &&
    game.自定义游戏设置?.极限模式 !== true &&
    !['地图编辑器', '胜利', '图鉴选择', '图鉴'].includes(game.游戏状态) &&
    (kind !== 'teamRestart' ||
      (game.是否是自定义关卡 !== true && game.是否为教程层 !== true && game.游戏状态 !== '编辑器游玩'))
  );
}

function next(binding, key) {
  const value = binding[key];
  if (!positive(value) || value >= Number.MAX_SAFE_INTEGER)
    throw new RangeError('Native team recovery counter exhausted');
  binding[key] = value + 1;
  return value;
}

function roots(actor) {
  return Object.fromEntries(identityKeys.map((key) => [key, actor[key]]));
}

function phaseCurrent(binding, phase, cohort = bodies(binding)) {
  const { runtime } = binding;
  return (
    current(binding) &&
    binding.phase === phase &&
    !phase.consumed &&
    runtime.state.world === phase.world &&
    phase.world.地牢 === phase.dungeon &&
    phase.world.所有地牢层 === phase.layers &&
    phase.world.当前层数 === phase.floor &&
    getWorldFloorEpoch(runtime) === phase.floorEpoch &&
    isKind(phase.kind) &&
    phase.canRespawn === allowed(runtime, phase.kind) &&
    cohort.length === binding.directory.list().length &&
    cohort.length === phase.sides.length &&
    cohort.every((actor) => {
      const side = phase.byActor.get(actor);
      return (
        side &&
        isWorldActor(runtime, actor) &&
        (!isWorldActorPresent(runtime, actor) || binding.ports.isDowned(actor)) &&
        identityKeys.every((key) => actor[key] === side.roots[key])
      );
    })
  );
}

function closePhase(binding, phase) {
  if (binding.phase !== phase) return false;
  binding.phase = null;
  phase.consumed = true;
  for (const side of phase.sides) {
    if (isWorldActor(binding.runtime, side.actor)) {
      binding.receipts.set(
        side.actor,
        Object.freeze({
          type: phase.kind,
          sessionId: phase.sessionId,
          proposalRevision: phase.proposalRevision,
          closed: true,
        }),
      );
    }
  }
  return true;
}

function makePhase(binding, cohort, kind = 'teamRecovery', saved = null) {
  const world = binding.runtime.state.world;
  if (
    !isKind(kind) ||
    !cohort.length ||
    cohort.length > MAX_ACTORS ||
    !Number.isSafeInteger(world.当前层数) ||
    world.当前层数 < 0
  )
    throw new RangeError('Native team recovery requires a bounded nonempty floor cohort');
  const phase = {
    kind,
    sessionId: saved?.sessionId ?? `${kind}:${binding.generation}:${next(binding, 'nextSession')}`,
    proposalRevision: next(binding, 'nextRevision'),
    floor: world.当前层数,
    floorEpoch: getWorldFloorEpoch(binding.runtime),
    world,
    dungeon: world.地牢,
    layers: world.所有地牢层,
    canRespawn: allowed(binding.runtime, kind),
    consumed: false,
    problem: null,
    admissionEpoch: Symbol('pending-team-recovery'),
    sides: cohort.map((actor) => ({ actor, roots: roots(actor), accepted: false })),
  };
  phase.byActor = new Map(phase.sides.map((side) => [side.actor, side]));
  binding.phase = phase;
  return phase;
}

/** The host owns identities, readiness and the one-shot native respawn port. */
export function registerWorldTeamRecoveryHost(runtime, host, ports) {
  if (authorities.has(runtime)) throw new Error('Native team recovery authority already registered');
  if (
    runtime.state.network?.联机模式 ||
    !host ||
    !ports ||
    ['ready', 'isDowned', 'prepare', 'commit', 'complete'].some((key) => typeof ports[key] !== 'function')
  )
    throw new TypeError('Native team recovery needs host-owned body and respawn ports');
  const generation = (generations.get(runtime) ?? 0) + 1;
  if (!positive(generation)) throw new RangeError('Native team recovery generation exhausted');
  generations.set(runtime, generation);
  const binding = {
    runtime,
    host,
    ports,
    active: true,
    state: runtime.state,
    directory: runtime.players,
    types: runtime.types,
    rules: runtime.rules,
    platform: runtime.platform,
    generation,
    nextSession: 1,
    nextRevision: 1,
    phase: null,
    receipts: new Map(),
    busy: false,
    taskDepth: 0,
    dirty: true,
  };
  authorities.set(runtime, binding);
  return true;
}

export function cancelWorldTeamRecoveryHost(runtime, host) {
  const binding = authorities.get(runtime);
  if (!binding || binding.host !== host) return false;
  binding.active = false;
  binding.phase = null;
  binding.receipts.clear();
  authorities.delete(runtime);
  return true;
}

export const isWorldTeamRecoveryBusy = (runtime) => authorities.get(runtime)?.busy === true;
export const hasWorldTeamRecovery = (runtime) => {
  const binding = authorities.get(runtime);
  return !!binding && current(binding) && (binding.phase !== null || binding.busy);
};

/** Private admission fence, including the synchronous commit-to-close microtask window. */
export function getWorldTeamRecoveryActionEpoch(runtime) {
  const binding = authorities.get(runtime);
  return binding && current(binding) && binding.phase
    ? binding.phase.admissionEpoch
    : getWorldFloorEpoch(runtime);
}

/** A damage/removal callback only marks intent; it never opens or executes recovery. */
export function markWorldTeamRecoveryDirty(runtime) {
  const binding = authorities.get(runtime);
  if (!binding || !current(binding)) return false;
  binding.dirty = true;
  return true;
}

export function worldTeamRecoveryNeedsSweep(runtime) {
  const binding = authorities.get(runtime);
  return !!binding && current(binding) && binding.dirty;
}

/** An owned respawn capability may nominate this phase, but cannot supply or consume consent. */
export function requestWorldTeamRecovery(runtime, actor) {
  const binding = authorities.get(runtime);
  if (!binding || !current(binding) || binding.busy || !isWorldActor(runtime, actor) ||
    !isWorldActorPresent(runtime, actor)) return false;
  const cohort = bodies(binding),
    present = cohort.filter((body) => isWorldActorPresent(runtime, body));
  if (
    !present.length ||
    cohort.length !== binding.directory.list().length ||
    !present.every((body) => binding.ports.isDowned(body))
  )
    return false;
  binding.dirty = true;
  runtime.events.emit('actor:recovery-request', { id: actor.id });
  return true;
}

/** Only the existing Host FIFO enters this scope; no future vote is awaited in it. */
export async function runWorldTeamRecoveryHostTask(runtime, host, task) {
  const binding = authorities.get(runtime);
  if (!binding || binding.host !== host || !current(binding)) return task();
  binding.taskDepth++;
  try {
    return await task();
  } finally {
    binding.taskDepth--;
  }
}

/** Bootstrap and end-of-task detection, never called from a projection/capture getter. */
export function sweepWorldTeamRecovery(runtime) {
  const binding = authorities.get(runtime);
  if (!binding || !current(binding) || !binding.taskDepth || binding.busy) return false;
  const cohort = bodies(binding),
    present = cohort.filter((actor) => isWorldActorPresent(runtime, actor));
  for (const actor of binding.receipts.keys())
    if (!isWorldActor(runtime, actor)) binding.receipts.delete(actor);
  // A checkpoint may be restored while every logical session is still absent.  The bodies
  // remain authoritative and downed, so mint the proposal before the first resume instead of
  // leaving the restored run in a permanent no-UI state.
  const allDown =
    cohort.length > 0 &&
    cohort.length === binding.directory.list().length &&
    (present.length > 0
      ? present.every((actor) => binding.ports.isDowned(actor))
      : cohort.every((actor) => binding.ports.isDowned(actor)));
  if (binding.ports.hasTerminalRun?.()) {
    const changed = binding.phase ? closePhase(binding, binding.phase) : false;
    binding.dirty = false;
    return changed;
  }
  if (
    allDown && present.length > 0 &&
    // Absence admits an ordinary team reset, never a fabricated hardcore death.
    cohort.every((actor) => binding.ports.isDowned(actor)) &&
    binding.runtime.state.game.自定义游戏设置?.极限模式 === true &&
    binding.ports.endRun?.(cohort)
  ) {
    if (binding.phase) closePhase(binding, binding.phase);
    binding.dirty = false;
    return true;
  }
  if (binding.phase && phaseCurrent(binding, binding.phase, cohort)) {
    binding.dirty = false;
    return false;
  }
  let changed = binding.phase ? closePhase(binding, binding.phase) : false;
  if (allDown) {
    makePhase(binding, cohort);
    changed = true;
  }
  binding.dirty = false;
  return changed;
}

/** Pause retains this actual body but invalidates its outstanding UI and consent. */
export function pauseWorldTeamRecoveryActor(runtime, actor) {
  const binding = authorities.get(runtime),
    phase = binding?.phase;
  if (!binding || !current(binding) || binding.busy || !phase) return false;
  const side = phase.byActor.get(actor);
  if (!side || !isWorldActor(runtime, actor)) return false;
  side.accepted = false;
  phase.proposalRevision = next(binding, 'nextRevision');
  phase.problem = null;
  return true;
}

/** True departure invalidates the old phase; a later FIFO sweep mints a fresh quorum. */
export function retireWorldTeamRecoveryActor(runtime, actor) {
  const binding = authorities.get(runtime);
  if (!binding || !current(binding)) return false;
  binding.receipts.delete(actor);
  binding.dirty = true;
  if (binding.busy) return false;
  return binding.phase?.byActor.has(actor) ? closePhase(binding, binding.phase) : false;
}

/** Pure, private per-body view; initial snapshot delivery need not be ready yet. */
export function peekWorldTeamRecovery(runtime, actor) {
  const binding = authorities.get(runtime);
  if (!binding || !current(binding) || !isWorldActor(runtime, actor) ||
    !isWorldActorPresent(runtime, actor)) return null;
  const phase = binding.phase,
    side = phase?.byActor.get(actor);
  if (!phase || !side || phase.consumed) return binding.receipts.get(actor) ?? null;
  if (!phaseCurrent(binding, phase)) return null;
  const participants = voters(binding, phase),
    required = participants.length,
    remaining = participants.filter((candidate) => !candidate.accepted).length,
    wholeTeam = required === phase.sides.length;
  const message =
    phase.problem ??
    (phase.canRespawn
      ? phase.kind === 'teamRestart'
        ? wholeTeam
          ? `全队已倒地。全员重新确认后清空物品，从第0层重新开始。已确认 ${required - remaining}/${required}。`
          : `在线队员均已倒地。在线全员确认后，全队清空物品并从第0层重新开始，离线队友随队重开。已确认 ${required - remaining}/${required}。`
        : wholeTeam
          ? `全队已倒地。全员确认后保留物品在本层重生。已确认 ${required - remaining}/${required}。`
          : `在线队员均已倒地。在线全员确认后，全队保留物品在本层重生，离线队友随队恢复。已确认 ${required - remaining}/${required}。`
      : phase.kind === 'teamRestart'
        ? `${wholeTeam ? '全队' : '在线队员均'}已倒地。当前模式不允许清空物品重新开始，请结束本局。`
        : `${wholeTeam ? '全队' : '在线队员均'}已倒地。当前模式不允许保留物品重生，请结束本局。`);
  const view = Object.freeze({
    type: phase.kind,
    sessionId: phase.sessionId,
    proposalRevision: phase.proposalRevision,
    floor: phase.floor,
    you: actor.id,
    accepted: side.accepted,
    required,
    remaining,
    canRespawn: phase.canRespawn,
    message,
  });
  if (!isTeamRecoveryView(view)) throw new TypeError('Invalid native team recovery private view');
  return view;
}

// A one-shot plan may expire between preparation and its final pre-write checks.
// Discard every vote; no stale confirmation may implicitly approve another attempt.
function retryRecovery(binding, phase, failure) {
  const code = typeof failure === 'string' && /^[A-Z0-9_]{1,80}$/.test(failure)
    ? failure : 'RECOVERY_UNAVAILABLE';
  phase.consumed = false;
  for (const side of phase.sides) side.accepted = false;
  phase.proposalRevision = next(binding, 'nextRevision');
  phase.problem = (phase.kind === 'teamRestart' ? '重新开始' : '重生') +
    '未执行（' + code + '）。进度已保留，请全员重新确认。';
  binding.dirty = true;
  return reject(code);
}

/** Strict intention only: no HP, target, floor, party list or item policy comes from a client. */
export async function settleWorldTeamRecovery(runtime, actor, request, targetKind = 'teamRecovery') {
  const binding = authorities.get(runtime),
    phase = binding?.phase;
  if (!binding || !current(binding) || !binding.taskDepth || binding.busy) return reject('BUSY');
  if (!isKind(targetKind) || !isTeamRecoveryConfirmData(request)) return reject('INVALID');
  if (!phase || !phaseCurrent(binding, phase) || !isWorldActor(runtime, actor))
    return reject('STALE_RECOVERY');
  const side = phase.byActor.get(actor);
  if (!side || !isWorldActorPresent(runtime, actor) || !binding.ports.ready(actor.id))
    return reject('NOT_READY');
  if (request.sessionId !== phase.sessionId || request.proposalRevision !== phase.proposalRevision)
    return reject('STALE_RECOVERY');
  // A different kind is a request for a fresh proposal, never a vote for either policy.
  if (targetKind !== phase.kind) {
    if (!request.accept) return reject('STALE_RECOVERY');
    if (!allowed(runtime, targetKind)) return reject('RECOVERY_FORBIDDEN');
    const cohort = phase.sides.map((candidate) => candidate.actor);
    closePhase(binding, phase);
    makePhase(binding, cohort, targetKind);
    binding.dirty = false;
    return { used: true, waiting: true, switched: true };
  }
  if (request.accept && !allowed(runtime, targetKind)) return reject('RECOVERY_FORBIDDEN');
  if (side.accepted !== request.accept) {
    side.accepted = request.accept;
    phase.proposalRevision = next(binding, 'nextRevision');
    phase.problem = null;
  }
  const participants = voters(binding, phase);
  if (!participants.length || !request.accept || !participants.every((candidate) => candidate.accepted))
    return { used: true, waiting: true };
  // Consent is consumed only by this ready request, never by timeout, quit, sweep or restore.
  if (!participants.every((candidate) => binding.ports.ready(candidate.actor.id))) {
    side.accepted = false;
    phase.proposalRevision = next(binding, 'nextRevision');
    return reject('RECOVERY_PEERS_NOT_READY');
  }
  const cohort = phase.sides.map((candidate) => candidate.actor),
    proposalRevision = phase.proposalRevision;
  binding.ports.settleInputs?.(cohort);
  // The trusted cleanup may undo a partial fountain rebuild. It owns these same bodies and
  // their item graphs; capture their settled roots before the pure respawn preparation.
  for (const candidate of phase.sides) candidate.roots = roots(candidate.actor);
  const plan = binding.ports.prepare(cohort, phase.kind);
  if (!plan) return retryRecovery(binding, phase, binding.ports.failureCode?.(phase.kind));
  const currentParticipants = voters(binding, phase);
  if (
    !phaseCurrent(binding, phase) ||
    phase.proposalRevision !== proposalRevision ||
    !isWorldActorPresent(runtime, actor) ||
    !binding.ports.ready(actor.id) ||
    !currentParticipants.length ||
    !currentParticipants.every((candidate) => candidate.accepted && binding.ports.ready(candidate.actor.id))
  )
    return reject('STALE_RECOVERY');
  binding.busy = true;
  phase.consumed = true;
  try {
    const result = await binding.ports.commit(plan, phase.kind);
    if (
      result?.committed === false && result.respawned === false && result.restarted !== true &&
      current(binding) && binding.phase === phase
    )
      return retryRecovery(binding, phase, result.code);
    const restarted = phase.kind === 'teamRestart';
    if (
      !current(binding) ||
      result?.respawned !== true ||
      runtime.state.world !== phase.world ||
      runtime.state.world.当前层数 !== (restarted ? 0 : phase.floor) ||
      (restarted &&
        (result.restarted !== true ||
          runtime.state.world.地牢 === phase.dungeon ||
          getWorldFloorEpoch(runtime) === phase.floorEpoch)) ||
      bodies(binding).length !== cohort.length ||
      binding.directory.list().length !== cohort.length ||
      !cohort.every(
        (body) =>
          isWorldActor(runtime, body) &&
          Number.isFinite(body.attributes.当前生命值) &&
          body.attributes.当前生命值 > 0,
      ) ||
      !binding.ports.complete(cohort)
    )
      throw new Error('Native team recovery postcondition failed');
    closePhase(binding, phase);
    binding.dirty = false;
    return { used: true, respawned: true, ...(restarted ? { restarted: true } : {}) };
  } catch (error) {
    // Native challenge rewards, RNG, status cleanup and root handoffs are not reversible writes.
    // An uncertain partial commit retires this authority rather than pretending to roll it back.
    try {
      binding.ports.onError?.(error);
    } catch {}
    binding.ports.onFatal?.(error);
    throw error;
  } finally {
    binding.busy = false;
  }
}

function validIds(value, nonempty = false) {
  return (
    Array.isArray(value) &&
    value.length <= MAX_ACTORS &&
    (!nonempty || value.length > 0) &&
    value.every(text) &&
    new Set(value).size === value.length
  );
}

function checkpointSession(saved, id, kind = 'teamRecovery') {
  if (!text(id) || !isKind(kind)) return false;
  const prefix = `${kind}:${saved.generation}:`;
  if (!id.startsWith(prefix)) return false;
  const suffix = id.slice(prefix.length);
  const ordinal = Number(suffix);
  return /^[1-9]\d*$/.test(suffix) && positive(ordinal) && ordinal < saved.nextSession;
}

/** Data validation for the authority adapter; it never creates a phase or a body. */
export function isWorldTeamRecoveryCheckpoint(saved) {
  if (
    !ownKeys(saved, ['version', 'generation', 'nextSession', 'nextRevision', 'phase', 'receipts']) ||
    ![1, 2].includes(saved.version) ||
    !positive(saved.generation) ||
    !positive(saved.nextSession) ||
    !positive(saved.nextRevision) ||
    saved.nextSession >= Number.MAX_SAFE_INTEGER ||
    saved.nextRevision >= Number.MAX_SAFE_INTEGER ||
    !Array.isArray(saved.receipts) ||
    saved.receipts.length > MAX_ACTORS
  )
    return false;
  const sessionOrdinals = new Map();
  const sessionCurrent = (id, kind) => {
    if (!checkpointSession(saved, id, kind)) return false;
    const ordinal = id.slice(id.lastIndexOf(':') + 1),
      previous = sessionOrdinals.get(ordinal);
    if (previous && previous !== id) return false;
    sessionOrdinals.set(ordinal, id);
    return true;
  };
  if (saved.phase !== null) {
    const phase = saved.phase,
      kind = saved.version === 1 ? 'teamRecovery' : phase?.kind,
      keys = ['sessionId', 'proposalRevision', 'floor', 'actorIds', 'acceptedIds', 'canRespawn'];
    if (
      !ownKeys(phase, saved.version === 1 ? keys : ['kind', ...keys]) ||
      !sessionCurrent(phase.sessionId, kind) ||
      !positive(phase.proposalRevision) ||
      phase.proposalRevision >= saved.nextRevision ||
      !Number.isSafeInteger(phase.floor) ||
      phase.floor < 0 ||
      !validIds(phase.actorIds, true) ||
      !validIds(phase.acceptedIds) ||
      !phase.acceptedIds.every((id) => phase.actorIds.includes(id)) ||
      typeof phase.canRespawn !== 'boolean' ||
      (!phase.canRespawn && phase.acceptedIds.length > 0)
    )
      return false;
  }
  const receiptActors = new Set();
  const closedCursors = new Map();
  return saved.receipts.every((receipt) => {
    const kind = saved.version === 1 ? 'teamRecovery' : receipt?.type,
      keys = ['actorId', 'sessionId', 'proposalRevision'],
      previous = closedCursors.get(receipt?.sessionId);
    if (
      !ownKeys(receipt, saved.version === 1 ? keys : ['type', ...keys]) ||
      !text(receipt.actorId) ||
      receiptActors.has(receipt.actorId) ||
      !sessionCurrent(receipt.sessionId, kind) ||
      !positive(receipt.proposalRevision) ||
      receipt.proposalRevision >= saved.nextRevision ||
      receipt.sessionId === saved.phase?.sessionId ||
      (previous && (previous.type !== kind || previous.proposalRevision !== receipt.proposalRevision))
    )
      return false;
    receiptActors.add(receipt.actorId);
    closedCursors.set(receipt.sessionId, { type: kind, proposalRevision: receipt.proposalRevision });
    return true;
  });
}

/** Stable future intent only. Busy/partial execution is never a save point.
 * A proposal containing a living away body is deliberately transient: save its real body,
 * allocator and closed receipts, not a false all-dead cursor. The restored FIFO will mint a
 * fresh proposal after real presence returns. No checkpoint fields or death flags are invented.
 */
export function snapshotWorldTeamRecovery(runtime) {
  const binding = authorities.get(runtime);
  if (!binding && !generations.has(runtime))
    return {
      version: 2,
      generation: 1,
      nextSession: 1,
      nextRevision: 1,
      phase: null,
      receipts: [],
    };
  if (!binding || !current(binding) || binding.busy)
    throw checkpointError('authority missing, closed or executing');
  const phase = binding.phase;
  if (phase && !phaseCurrent(binding, phase)) throw checkpointError('phase needs a FIFO sweep');
  const persistentPhase = phase && phase.sides.every((side) => binding.ports.isDowned(side.actor))
    ? phase : null;
  const saved = {
    version: 2,
    generation: binding.generation,
    nextSession: binding.nextSession,
    nextRevision: binding.nextRevision,
    phase: persistentPhase
      ? {
          kind: persistentPhase.kind,
          sessionId: persistentPhase.sessionId,
          proposalRevision: persistentPhase.proposalRevision,
          floor: persistentPhase.floor,
          actorIds: persistentPhase.sides.map((side) => side.actor.id),
          acceptedIds: voters(binding, persistentPhase).filter((side) => side.accepted).map((side) => side.actor.id),
          canRespawn: persistentPhase.canRespawn,
        }
      : null,
    receipts: [...binding.receipts]
      .filter(([actor]) => isWorldActor(runtime, actor))
      .map(([actor, view]) => ({
        actorId: actor.id,
        type: view.type,
        sessionId: view.sessionId,
        proposalRevision: view.proposalRevision,
      })),
  };
  if (!isWorldTeamRecoveryCheckpoint(saved)) throw checkpointError('invalid stable cursor');
  return saved;
}

/** Birth-only import preserves phase identity and sequence history, but never restores consent. */
export function restoreWorldTeamRecovery(runtime, host, saved) {
  const binding = authorities.get(runtime);
  if (
    !binding ||
    binding.host !== host ||
    !current(binding) ||
    binding.busy ||
    binding.phase ||
    binding.receipts.size ||
    binding.nextSession !== 1 ||
    binding.nextRevision !== 1 ||
    !isWorldTeamRecoveryCheckpoint(saved)
  )
    throw checkpointError('invalid or non-fresh hydration');
  const cohort = bodies(binding);
  const byId = new Map(cohort.map((actor) => [actor.id, actor])),
    kind = saved.version === 1 ? 'teamRecovery' : saved.phase?.kind;
  if (saved.receipts.some((receipt) => !byId.has(receipt.actorId)))
    throw checkpointError('closed cursor body missing');
  if (
    saved.phase &&
    (saved.phase.floor !== runtime.state.world.当前层数 ||
      saved.phase.canRespawn !== allowed(runtime, kind) ||
      cohort.length !== saved.phase.actorIds.length ||
      cohort.length !== binding.directory.list().length ||
      !saved.phase.actorIds.every((id) => byId.has(id) && binding.ports.isDowned(byId.get(id))))
  )
    throw checkpointError('pending cohort, floor or policy changed');
  binding.generation = saved.generation;
  generations.set(runtime, saved.generation);
  binding.nextSession = saved.nextSession;
  binding.nextRevision = saved.nextRevision;
  for (const receipt of saved.receipts)
    binding.receipts.set(
      byId.get(receipt.actorId),
      Object.freeze({
        type: saved.version === 1 ? 'teamRecovery' : receipt.type,
        sessionId: receipt.sessionId,
        proposalRevision: receipt.proposalRevision,
        closed: true,
      }),
    );
  if (saved.phase) makePhase(binding, cohort, kind, saved.phase);
  binding.dirty = true;
  return true;
}
