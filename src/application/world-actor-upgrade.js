import { applyUpgradeTalent, selectUpgradeTalents } from '../features/player/upgrade.js';
import { createAuthorityUpgradeView } from '../ui/player/upgrade.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { cancelLocalPlayerUpgrade } from './player-upgrade.js';
import { hasWorldTrades, isWorldTradeBusy } from './world-party-trade.js';

const phases = new WeakMap(),
  sequences = new WeakMap(),
  awarded = new WeakMap(),
  watched = new WeakSet(),
  opening = new WeakSet(),
  hosts = new WeakMap(),
  receipts = new WeakMap();
const maxReceipts = 64;
const checkpointStatuses = new Set([
  'pending',
  'settled',
  'refused',
  'partial-failure',
  'retired',
  'expired',
  'host',
  'cancelled',
  'floor',
  'talents-changed',
  'presentation',
]);
const text = (value, length = 256) => typeof value === 'string' && value.length > 0 && value.length <= length;
const reference = (value) => value !== null && (typeof value === 'object' || typeof value === 'function');
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const ownValue = (value, key) => {
  const field = value && Object.getOwnPropertyDescriptor(value, key);
  return field && Object.hasOwn(field, 'value') ? field.value : undefined;
};
const isMember = (runtime, actor) =>
  actor != null && (actor === getLocalActor(runtime) || isWorldActor(runtime, actor));

function warn(runtime, message, error) {
  try {
    runtime.platform?.console?.warn?.(message, error);
  } catch {}
}

function receiptFor(runtime, actor, sessionId) {
  return receipts.get(runtime)?.get(actor)?.get(sessionId);
}
function rememberReceipt(record) {
  const { phase, actor } = record;
  // Restored retired participants have no executable body. Do not attach their old
  // session receipts to a newly registered body that happens to reuse the same ID.
  if (!actor || record.boundToCurrentBody === false) return;
  let actors = receipts.get(phase.runtime);
  if (!actors) receipts.set(phase.runtime, (actors = new WeakMap()));
  let history = actors.get(actor);
  if (!history) actors.set(actor, (history = new Map()));
  // Retired receipts contain data only: no actor, phase, world, DOM or effect capabilities.
  history.delete(record.id);
  history.set(
    record.id,
    Object.freeze({
      phaseId: phase.id,
      rewardId: phase.rewardId,
      consumed: record.consumed,
      choiceId: record.consumedChoice,
      status: record.receiptStatus,
    }),
  );
  while (history.size > maxReceipts) history.delete(history.keys().next().value);
}

function ledger(runtime) {
  const scope = runtime.state.world.所有地牢层 ?? runtime.state.world;
  let entry = awarded.get(runtime);
  if (entry?.scope !== scope) {
    entry = { scope, rewards: new Map() };
    awarded.set(runtime, entry);
  }
  return entry.rewards;
}

export function isWorldUpgradeBusy(runtime, actor) {
  return phases.has(runtime) && isMember(runtime, actor);
}
export function hasWorldUpgrade(runtime, actor) {
  return phases.get(runtime)?.records.has(actor) ?? false;
}
/** Pending or executing is a queue/turn gate; reading it never sweeps a phase. */
export function hasWorldUpgradePhase(runtime) {
  return phases.has(runtime);
}

function rootsCurrent(phase) {
  const { runtime } = phase;
  try {
    const binding = hosts.get(runtime) ?? null;
    return (
      !runtime.disposed &&
      !phase.closed &&
      runtime.state === phase.state &&
      runtime.state.game === phase.game &&
      runtime.state.network === phase.network &&
      !runtime.state.network?.联机模式 &&
      runtime.players === phase.directory &&
      getLocalActor(runtime) === phase.local &&
      runtime.data === phase.data &&
      runtime.data.玩家天赋池 === phase.pool &&
      runtime.types === phase.types &&
      runtime.rules === phase.rules &&
      runtime.events === phase.events &&
      runtime.platform === phase.platform &&
      binding === phase.binding &&
      (binding === null || (binding.active && binding.host === phase.host && phase.host.closed !== true)) &&
      runtime.state.world === phase.world &&
      phase.world.所有地牢层 === phase.floors &&
      phase.world.地牢 === phase.dungeon &&
      phase.world.当前层数 === phase.floor
    );
  } catch {
    return false;
  }
}
function worldCurrent(phase) {
  return phases.get(phase.runtime) === phase && rootsCurrent(phase);
}
function ownerCurrent(record) {
  const { phase, actor } = record;
  try {
    return (
      !record.retired &&
      worldCurrent(phase) &&
      actor.id === record.actorId &&
      isMember(phase.runtime, actor) &&
      actor.attributes === record.attributes &&
      actor.initialAttributes === record.initial &&
      actor.permanentBuffs === record.permanent &&
      actor.inventory === record.inventory &&
      actor.equipment === record.equipment &&
      actor.attributes.当前生命值 > 0 &&
      (!record.locked || actor.attributes.允许移动 > 0)
    );
  } catch {
    return false;
  }
}
const phaseRecords = (phase) => phase.recordOrder ?? [...phase.records.values()];
const remaining = (phase) =>
  phaseRecords(phase).filter((record) => !record.retired && record.selected === null).length;
function view(record) {
  return Object.freeze({
    type: 'upgrade',
    phaseId: record.phase.id,
    sessionId: record.id,
    floor: record.phase.floor,
    title: '选择升级天赋',
    choices: Object.freeze(record.choices.map((choice) => Object.freeze({ ...choice.view }))),
    selected: record.selected,
    remaining: remaining(record.phase),
  });
}
function emit(record, data) {
  if (!record.actor || record.boundToCurrentBody === false) return;
  try {
    record.phase.runtime.events?.emit?.('actor:interaction', { id: record.actor.id, data });
  } catch (error) {
    warn(record.phase.runtime, 'Upgrade presentation failed', error);
  }
}
function release(record) {
  if (!record.locked) return;
  record.locked = false;
  const field = Object.getOwnPropertyDescriptor(record.attributes, '允许移动');
  if (field && Object.hasOwn(field, 'value') && field.writable && counter(field.value) && field.value > 0)
    record.attributes.允许移动 = field.value - 1;
}
function removeView(record) {
  const display = record.view;
  record.view = null;
  try {
    display?.remove();
  } catch (error) {
    warn(record.phase.runtime, 'Upgrade view cleanup failed', error);
  }
}
function retireRecord(record, reason = 'retired') {
  if (record.retired) return false;
  record.retired = true;
  if (!record.consumed) record.receiptStatus = reason;
  else if (record.receiptStatus === 'executing') record.receiptStatus = 'partial-failure';
  rememberReceipt(record);
  release(record);
  removeView(record);
  emit(record, { type: 'upgrade', phaseId: record.phase.id, sessionId: record.id, closed: true });
  return true;
}
function closePhase(phase, reason) {
  if (phases.get(phase.runtime) !== phase) return;
  phases.delete(phase.runtime);
  phase.closed = true;
  for (const record of phaseRecords(phase)) {
    if (!record.consumed && !record.retired) record.receiptStatus = reason;
    rememberReceipt(record);
    release(record);
    removeView(record);
  }
  const result = {
    phaseId: phase.id,
    rewardId: phase.rewardId,
    reason,
    completed: phaseRecords(phase)
      .filter((record) => record.selected !== null)
      .map((record) => record.actorId),
    cancelled: phaseRecords(phase)
      .filter((record) => record.selected === null)
      .map((record) => record.actorId),
  };
  phase.resolve(result);
  for (const record of phaseRecords(phase))
    emit(record, { type: 'upgrade', phaseId: phase.id, sessionId: record.id, closed: true });
  try {
    phase.runtime.events?.emit?.('upgrade:complete', result);
  } catch (error) {
    warn(phase.runtime, 'Upgrade completion presentation failed', error);
  }
}
function publish(phase) {
  if (!worldCurrent(phase)) {
    closePhase(phase, 'expired');
    return;
  }
  for (const record of phase.records.values()) {
    if (record.retired) continue;
    if (!ownerCurrent(record)) {
      retireRecord(record, 'expired');
    }
  }
  if (!remaining(phase)) {
    closePhase(phase, 'settled');
    return;
  }
  for (const record of phase.records.values()) {
    if (!worldCurrent(phase)) break;
    if (!record.retired) {
      const data = view(record);
      try {
        record.view?.update(data);
      } catch (error) {
        warn(phase.runtime, 'Upgrade view update failed', error);
      }
      emit(record, data);
    }
  }
}

export function retireWorldUpgradeActor(runtime, actor) {
  const phase = phases.get(runtime),
    record = phase?.records.get(actor);
  if (!record || !retireRecord(record)) return;
  if (!phase.busy) publish(phase);
}
export function cancelWorldUpgrade(runtime) {
  const phase = phases.get(runtime);
  if (phase) closePhase(phase, 'cancelled');
}

/** A trusted host binding is independent of transport pauses and delivery epochs. */
export function registerWorldUpgradeHost(runtime, host) {
  if (!reference(runtime) || !reference(host) || runtime.disposed || host.closed === true)
    throw new TypeError('Upgrade host binding requires a live runtime and trusted host');
  const old = hosts.get(runtime);
  if (old?.active && old.host === host) return true;
  const binding = { host, active: true };
  hosts.set(runtime, binding);
  const phase = phases.get(runtime);
  if (phase && phase.binding !== binding) closePhase(phase, 'host');
  return true;
}
export function cancelWorldUpgradeHost(runtime, host) {
  if (!reference(host)) return false;
  const binding = hosts.get(runtime),
    phase = phases.get(runtime);
  const bound = binding?.active === true && binding.host === host;
  if (bound) {
    // Keep an inert epoch marker, not a closed host or implicit local fallback authority.
    binding.active = false;
    binding.host = null;
  }
  const ownsPhase = phase?.host === host;
  if (ownsPhase) closePhase(phase, 'host');
  return bound || ownsPhase;
}

/** Pure new-run gate. World/attribute/epoch handoffs belong to the restart kernel. */
export function canResetWorldUpgradeRun(runtime, host) {
  if (!reference(runtime) || !reference(host)) return false;
  const binding = hosts.get(runtime);
  if (
    runtime.disposed ||
    host.closed === true ||
    runtime.nativeHost !== host ||
    binding?.active !== true ||
    binding.host !== host ||
    runtime.state.network?.联机模式 ||
    runtime.players?.localIsObserver !== true ||
    opening.has(runtime) ||
    phases.has(runtime)
  )
    return false;
  const roster = runtime.players.list();
  return (
    roster.length > 0 &&
    roster.length <= 64 &&
    roster.every((actor) => isWorldActor(runtime, actor)) &&
    new Set(roster.map((actor) => actor.id)).size === roster.length &&
    counter(sequences.get(runtime) ?? 0)
  );
}

/** Trusted destructive new-run step, never Host disposal or transport-ledger reset. */
export function resetWorldUpgradeRun(runtime, host) {
  if (!canResetWorldUpgradeRun(runtime, host)) return false;
  const scope = runtime.state.world.所有地牢层 ?? runtime.state.world,
    remembered = receipts.get(runtime),
    local = getLocalActor(runtime);
  awarded.set(runtime, { scope, rewards: new Map() });
  // Native bodies survive this reset, so their consumed receipts cannot retain old
  // awarded identities. The inert local observer history keeps its legacy exception.
  for (const actor of runtime.players.list()) if (actor !== local) remembered?.delete(actor);
  return true;
}

/** Pure private projection: snapshots never retire, unlock, draw, resample or mint tickets. */
export function peekWorldUpgrade(runtime, actor) {
  const phase = phases.get(runtime),
    record = phase?.records.get(actor);
  return record && !record.retired && !phase.busy && ownerCurrent(record) ? view(record) : null;
}
/** Sweep explicitly before capture, not from the projection getter. */
export function sweepWorldUpgrade(runtime) {
  const phase = phases.get(runtime);
  if (!phase || phase.busy) return;
  if (
    !worldCurrent(phase) ||
    !remaining(phase) ||
    [...phase.records.values()].some((record) => !record.retired && !ownerCurrent(record))
  )
    publish(phase);
}

export function getWorldUpgrade(runtime, actor) {
  sweepWorldUpgrade(runtime);
  return peekWorldUpgrade(runtime, actor);
}

function eligibleTalent(talent) {
  return (
    talent &&
    text(talent.id) &&
    text(talent.名称) &&
    text(talent.图标, 64) &&
    text(talent.描述, 2048) &&
    text(talent.稀有度, 64) &&
    typeof talent.行动 === 'function' &&
    Number.isFinite(talent.权重) &&
    talent.权重 > 0
  );
}

function watchWorldUpgrade(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  const off = [
    runtime.players.onRemove((actor) => retireWorldUpgradeActor(runtime, actor)),
    runtime.events.on('actor:down', ({ id }) => {
      if (runtime.players.has(id)) retireWorldUpgradeActor(runtime, runtime.players.require(id));
    }),
    runtime.events.on('team:arrived', () => {
      const current = phases.get(runtime);
      if (current && !worldCurrent(current)) closePhase(current, 'floor');
    }),
    runtime.events.on('session:connecting', () => cancelWorldUpgrade(runtime)),
  ];
  runtime.onDispose?.(() => {
    cancelWorldUpgrade(runtime);
    for (const stop of off) stop?.();
    watched.delete(runtime);
  });
}

/** Only a trusted rules host starts a reward; clients can only select an offered choice. */
function createWorldUpgrade(runtime, rewardId, actorIds) {
  if (isWorldTradeBusy(runtime) || hasWorldTrades(runtime)) return { started: false, code: 'ACTOR_BUSY' };
  if (
    runtime.disposed ||
    runtime.state.network?.联机模式 ||
    !text(rewardId) ||
    !Array.isArray(actorIds) ||
    actorIds.length === 0 ||
    actorIds.length > 256 ||
    new Set(actorIds).size !== actorIds.length
  )
    return { started: false, code: 'INVALID_REWARD' };
  const binding = hosts.get(runtime) ?? null;
  if (binding && (!binding.active || binding.host.closed === true))
    return { started: false, code: 'HOST_CLOSED' };
  const existing = phases.get(runtime);
  if (existing) {
    if (!worldCurrent(existing)) closePhase(existing, 'expired');
    else
      return existing.rewardId === rewardId
        ? { started: true, phaseId: existing.id, existing: true }
        : { started: false, code: 'UPGRADE_BUSY' };
  }
  const actors = actorIds.map((id) => (runtime.players?.has(id) ? runtime.players.require(id) : null));
  if (actors.some((actor) => !isMember(runtime, actor))) return { started: false, code: 'INVALID_ACTOR' };
  const rewards = ledger(runtime),
    done = rewards.get(rewardId) ?? new Set();
  const participants = actors.filter((actor) => !done.has(actor.id));
  if (!participants.length) return { started: false, code: 'ALREADY_AWARDED' };
  const ready = (actor) =>
    actor.attributes.当前生命值 > 0 &&
    actor.attributes.允许移动 === 0 &&
    !actor.isGrappling &&
    !actor.isTeleporting &&
    !actor.isPlacingObstacle;
  if (!participants.every(ready)) return { started: false, code: 'ACTOR_BUSY' };
  const pool = runtime.data.玩家天赋池;
  if (!Array.isArray(pool) || pool.length > 4096) return { started: false, code: 'INVALID_TALENTS' };
  const choices = pool.filter(eligibleTalent);
  if (!choices.length) return { started: false, code: 'NO_TALENTS' };
  const sequence = (sequences.get(runtime) ?? 0) + 1;
  if (!Number.isSafeInteger(sequence)) return { started: false, code: 'LIMIT' };
  const phase = {
    runtime,
    rewardId,
    id: `upgrade:${sequence}`,
    records: new Map(),
    pool,
    awarded: done,
    state: runtime.state,
    game: runtime.state.game,
    network: runtime.state.network,
    directory: runtime.players,
    local: getLocalActor(runtime),
    data: runtime.data,
    types: runtime.types,
    rules: runtime.rules,
    events: runtime.events,
    platform: runtime.platform,
    binding,
    host: binding?.host ?? null,
    world: runtime.state.world,
    floors: runtime.state.world.所有地牢层,
    dungeon: runtime.state.world.地牢,
    floor: runtime.state.world.当前层数,
    busy: false,
    closed: false,
  };
  phase.completion = new Promise((resolve) => {
    phase.resolve = resolve;
  });
  try {
    for (const [index, actor] of participants.entries()) {
      const record = {
        phase,
        actor,
        actorId: actor.id,
        id: `${phase.id}:${index}`,
        attributes: actor.attributes,
        initial: actor.initialAttributes,
        permanent: actor.permanentBuffs,
        inventory: actor.inventory,
        equipment: actor.equipment,
        selected: null,
        consumed: false,
        consumedChoice: null,
        receiptStatus: 'pending',
        retired: false,
        locked: false,
        choices: selectUpgradeTalents(choices, runtime.state.game.prng, 3).map((talent, index) => ({
          talent,
          action: talent.行动,
          view: {
            choiceId: String(index),
            name: talent.名称,
            description: talent.描述,
            icon: talent.图标,
            rarity: talent.稀有度,
          },
        })),
      };
      phase.records.set(actor, record);
    }
  } catch (error) {
    warn(runtime, 'Upgrade choices refused', error);
    return { started: false, code: 'INVALID_TALENTS' };
  }
  if (
    !rootsCurrent(phase) ||
    runtime.data.玩家天赋池 !== phase.pool ||
    [...phase.records.values()].some(
      (record) =>
        !isMember(runtime, record.actor) ||
        !ready(record.actor) ||
        record.actor.attributes !== record.attributes ||
        record.actor.permanentBuffs !== record.permanent ||
        record.actor.initialAttributes !== record.initial ||
        record.actor.inventory !== record.inventory ||
        record.actor.equipment !== record.equipment,
    )
  )
    return { started: false, code: 'STALE_REWARD' };
  sequences.set(runtime, sequence);
  rewards.set(rewardId, done);
  phases.set(runtime, phase);
  for (const record of phase.records.values()) {
    record.attributes.允许移动++;
    record.locked = true;
  }
  watchWorldUpgrade(runtime);
  publish(phase);
  return { started: true, phaseId: phase.id };
}

export function beginWorldUpgrade(runtime, rewardId, actorIds) {
  if (opening.has(runtime)) return { started: false, code: 'UPGRADE_BUSY' };
  opening.add(runtime);
  try {
    return createWorldUpgrade(runtime, rewardId, actorIds);
  } finally {
    opening.delete(runtime);
  }
}

const checkpointCheck = (value, code = 'UPGRADE_CHECKPOINT_INVALID') => {
  if (!value) throw Object.assign(new TypeError(code), { code });
};
const phaseSequence = (id) => {
  const match = typeof id === 'string' && /^upgrade:([1-9]\d*)$/.exec(id);
  const value = match ? Number(match[1]) : NaN;
  checkpointCheck(counter(value) && value > 0);
  return value;
};
const sessionInPhase = (id, phaseId) => {
  if (typeof id !== 'string' || !id.startsWith(phaseId + ':')) return false;
  const suffix = id.slice(phaseId.length + 1);
  return /^(?:0|[1-9]\d{0,2})$/.test(suffix) && Number(suffix) < 256;
};
function checkpointView(input) {
  const data = {
    choiceId: ownValue(input, 'choiceId'),
    name: ownValue(input, 'name'),
    description: ownValue(input, 'description'),
    icon: ownValue(input, 'icon'),
    rarity: ownValue(input, 'rarity'),
  };
  checkpointCheck(
    input &&
      Object.keys(input).length === 5 &&
      text(data.choiceId, 64) &&
      text(data.name) &&
      text(data.description, 2048) &&
      text(data.icon, 64) &&
      text(data.rarity, 64),
  );
  return data;
}
function checkpointCatalog(runtime) {
  const pool = runtime.data.玩家天赋池;
  checkpointCheck(Array.isArray(pool) && pool.length <= 4096, 'UPGRADE_CHECKPOINT_TALENTS');
  const talents = new Map();
  for (const talent of pool) {
    if (!eligibleTalent(talent)) continue;
    checkpointCheck(
      !talents.has(talent.id) || talents.get(talent.id) === talent,
      'UPGRADE_CHECKPOINT_TALENTS',
    );
    talents.set(talent.id, talent);
  }
  return { pool, talents };
}
function checkpointTalent(catalog, id, view) {
  const talent = catalog.talents.get(id);
  checkpointCheck(
    talent &&
      view.name === talent.名称 &&
      view.description === talent.描述 &&
      view.icon === talent.图标 &&
      view.rarity === talent.稀有度,
    'UPGRADE_CHECKPOINT_TALENTS',
  );
  return talent;
}
function checkpointReceipt(sessionId, input, sequence) {
  const phaseId = ownValue(input, 'phaseId'),
    rewardId = ownValue(input, 'rewardId'),
    consumed = ownValue(input, 'consumed'),
    choiceId = ownValue(input, 'choiceId'),
    status = ownValue(input, 'status');
  checkpointCheck(
    phaseSequence(phaseId) <= sequence &&
      sessionInPhase(sessionId, phaseId) &&
      text(rewardId) &&
      typeof consumed === 'boolean' &&
      (choiceId === null || text(choiceId, 64)) &&
      consumed === (choiceId !== null) &&
      checkpointStatuses.has(status),
  );
  checkpointCheck(!['settled', 'refused', 'partial-failure'].includes(status) || consumed);
  return { sessionId, phaseId, rewardId, consumed, choiceId, status };
}
function checkpointRecord(input, awardedIds) {
  checkpointCheck(
    text(input.actorId) &&
      sessionInPhase(input.sessionId, input.phaseId) &&
      typeof input.boundToCurrentBody === 'boolean' &&
      typeof input.retired === 'boolean' &&
      typeof input.locked === 'boolean' &&
      typeof input.consumed === 'boolean' &&
      checkpointStatuses.has(input.receiptStatus) &&
      Array.isArray(input.choices) &&
      input.choices.length > 0 &&
      input.choices.length <= 3,
  );
  const choices = new Set(input.choices.map((choice) => choice.view.choiceId));
  checkpointCheck(
    choices.size === input.choices.length &&
      new Set(input.choices.map((choice) => choice.talentId)).size === input.choices.length &&
      (input.selected === null || choices.has(input.selected)) &&
      (input.consumedChoice === null || choices.has(input.consumedChoice)) &&
      input.consumed === (input.consumedChoice !== null),
  );
  checkpointCheck(
    input.selected === null ||
      (input.consumed && input.selected === input.consumedChoice && input.receiptStatus === 'settled'),
  );
  checkpointCheck(input.boundToCurrentBody || (input.retired && !input.locked));
  checkpointCheck(input.retired ? !input.locked : input.locked);
  checkpointCheck(!input.consumed || awardedIds.has(input.actorId));
  checkpointCheck(
    input.retired ||
      (input.consumed
        ? input.selected !== null && input.receiptStatus === 'settled'
        : input.selected === null && input.receiptStatus === 'pending'),
  );
  checkpointCheck(
    !['refused', 'partial-failure'].includes(input.receiptStatus) ||
      (input.consumed && input.retired && input.selected === null),
  );
}

/** Pure settled data only. Reading never sweeps, closes, unlocks or resamples a phase. */
export function snapshotWorldUpgrade(runtime) {
  checkpointCheck(!runtime.disposed && !runtime.state.network?.联机模式);
  const phase = phases.get(runtime);
  checkpointCheck(!opening.has(runtime) && !phase?.busy, 'UPGRADE_CHECKPOINT_BUSY');
  if (phase) checkpointCheck(worldCurrent(phase), 'UPGRADE_CHECKPOINT_STALE');
  const scope = runtime.state.world.所有地牢层 ?? runtime.state.world,
    entry = awarded.get(runtime),
    sequence = sequences.get(runtime) ?? 0;
  checkpointCheck(
    counter(sequence) && (!entry || entry.rewards instanceof Map) && (!phase || entry?.scope === scope),
    'UPGRADE_CHECKPOINT_INCONSISTENT',
  );
  // A full local game reset changes the world scope but preserves the physical
  // local actor's old receipts. Match ledger()'s lazy empty-world semantics without
  // mutating it during snapshot; a stale active phase remains a capture failure.
  const rewards = entry?.scope === scope ? entry.rewards : new Map();
  const awardedData = [...rewards].map(([rewardId, ids]) => {
    checkpointCheck(text(rewardId) && ids instanceof Set && [...ids].every((id) => text(id)));
    return { rewardId, actorIds: [...ids] };
  });
  const local = getLocalActor(runtime),
    roster = [local, ...runtime.players.list().filter((actor) => actor !== local)],
    members = new Set(roster),
    remembered = receipts.get(runtime),
    receiptData = [];
  checkpointCheck(
    new Set(roster.map((actor) => actor.id)).size === roster.length &&
      roster.every((actor) => isMember(runtime, actor)),
  );
  for (const actor of roster) {
    const history = remembered?.get(actor);
    if (!history) continue;
    checkpointCheck(history instanceof Map && history.size <= maxReceipts);
    receiptData.push({
      actorId: actor.id,
      entries: [...history].map(([id, data]) => checkpointReceipt(id, data, sequence)),
    });
  }
  let phaseData = null;
  if (phase) {
    const catalog = checkpointCatalog(runtime),
      records = phaseRecords(phase);
    checkpointCheck(
      phaseSequence(phase.id) <= sequence &&
        phase.pool === catalog.pool &&
        rewards.get(phase.rewardId) === phase.awarded &&
        Array.isArray(records) &&
        records.length > 0 &&
        records.length <= 256 &&
        new Set(records).size === records.length &&
        [...phase.records.values()].every((record) => records.includes(record)),
      'UPGRADE_CHECKPOINT_INCONSISTENT',
    );
    const recordData = records.map((record) => {
      const bound =
        record.boundToCurrentBody !== false &&
        members.has(record.actor) &&
        record.actor.id === record.actorId &&
        isMember(runtime, record.actor);
      checkpointCheck(record.phase === phase && (record.retired || ownerCurrent(record)));
      if (record.locked)
        checkpointCheck(
          bound && record.attributes === record.actor.attributes && record.attributes.允许移动 === 1,
          'UPGRADE_CHECKPOINT_LOCK',
        );
      const choices = record.choices.map((choice) => {
        const view = checkpointView(choice.view),
          talentId = choice.talent?.id ?? choice.talentId,
          talent = checkpointTalent(catalog, talentId, view);
        checkpointCheck(
          !choice.talent || (choice.talent === talent && choice.action === talent.行动),
          'UPGRADE_CHECKPOINT_TALENTS',
        );
        return { talentId, view };
      });
      const data = {
        actorId: record.actorId,
        sessionId: record.id,
        boundToCurrentBody: bound,
        selected: record.selected,
        consumed: record.consumed,
        consumedChoice: record.consumedChoice,
        receiptStatus: record.receiptStatus,
        retired: record.retired,
        locked: record.locked,
        choices,
      };
      checkpointRecord({ ...data, phaseId: phase.id }, phase.awarded);
      return data;
    });
    checkpointCheck(
      new Set(recordData.map((record) => record.actorId)).size === recordData.length &&
        new Set(recordData.map((record) => record.sessionId)).size === recordData.length &&
        remaining(phase) > 0,
      'UPGRADE_CHECKPOINT_INCONSISTENT',
    );
    phaseData = {
      phaseId: phase.id,
      rewardId: phase.rewardId,
      floor: phase.floor,
      remaining: remaining(phase),
      records: recordData,
    };
  }
  return { version: 1, sequence, awarded: awardedData, receipts: receiptData, phase: phaseData };
}

/** Fresh post-registration import. The saved lock/effects already live in the restored bodies. */
export function restoreWorldUpgrade(runtime, host, saved, { actors } = {}) {
  const binding = hosts.get(runtime);
  checkpointCheck(
    !runtime.disposed &&
      !runtime.state.network?.联机模式 &&
      actors instanceof Map &&
      binding?.active &&
      binding.host === host &&
      host.closed !== true,
    'UPGRADE_CHECKPOINT_HOST',
  );
  checkpointCheck(
    !opening.has(runtime) &&
      !phases.has(runtime) &&
      !sequences.has(runtime) &&
      !awarded.has(runtime) &&
      !receipts.has(runtime),
    'UPGRADE_CHECKPOINT_NOT_FRESH',
  );
  checkpointCheck(
    saved?.version === 1 &&
      counter(saved.sequence) &&
      Array.isArray(saved.awarded) &&
      Array.isArray(saved.receipts),
  );
  const findActor = (id) => {
    const actor = actors.get(id);
    checkpointCheck(actor?.id === id && isMember(runtime, actor), 'UPGRADE_CHECKPOINT_BODY');
    return actor;
  };
  const rewards = new Map();
  for (const reward of saved.awarded) {
    checkpointCheck(
      text(reward.rewardId) &&
        !rewards.has(reward.rewardId) &&
        Array.isArray(reward.actorIds) &&
        reward.actorIds.every((id) => text(id)) &&
        new Set(reward.actorIds).size === reward.actorIds.length,
    );
    rewards.set(reward.rewardId, new Set(reward.actorIds));
  }
  const histories = new WeakMap(),
    receiptActors = new Set();
  for (const data of saved.receipts) {
    const actor = findActor(data.actorId);
    checkpointCheck(
      !receiptActors.has(actor) && Array.isArray(data.entries) && data.entries.length <= maxReceipts,
    );
    receiptActors.add(actor);
    const history = new Map();
    for (const input of data.entries) {
      const receipt = checkpointReceipt(input.sessionId, input, saved.sequence);
      checkpointCheck(!history.has(receipt.sessionId));
      history.set(
        receipt.sessionId,
        Object.freeze({
          phaseId: receipt.phaseId,
          rewardId: receipt.rewardId,
          consumed: receipt.consumed,
          choiceId: receipt.choiceId,
          status: receipt.status,
        }),
      );
    }
    histories.set(actor, history);
  }
  let phase = null;
  if (saved.phase !== null) {
    const data = saved.phase,
      catalog = checkpointCatalog(runtime);
    checkpointCheck(
      data &&
        phaseSequence(data.phaseId) <= saved.sequence &&
        text(data.rewardId) &&
        rewards.has(data.rewardId) &&
        data.floor === runtime.state.world.当前层数 &&
        Array.isArray(data.records) &&
        data.records.length > 0 &&
        data.records.length <= 256,
    );
    phase = {
      runtime,
      rewardId: data.rewardId,
      id: data.phaseId,
      records: new Map(),
      recordOrder: [],
      pool: catalog.pool,
      awarded: rewards.get(data.rewardId),
      state: runtime.state,
      game: runtime.state.game,
      network: runtime.state.network,
      directory: runtime.players,
      local: getLocalActor(runtime),
      data: runtime.data,
      types: runtime.types,
      rules: runtime.rules,
      events: runtime.events,
      platform: runtime.platform,
      binding,
      host,
      world: runtime.state.world,
      floors: runtime.state.world.所有地牢层,
      dungeon: runtime.state.world.地牢,
      floor: data.floor,
      busy: false,
      closed: false,
    };
    const ids = new Set(),
      sessions = new Set();
    for (const input of data.records) {
      checkpointRecord({ ...input, phaseId: data.phaseId }, phase.awarded);
      checkpointCheck(!ids.has(input.actorId) && !sessions.has(input.sessionId));
      ids.add(input.actorId);
      sessions.add(input.sessionId);
      const actor = input.boundToCurrentBody ? findActor(input.actorId) : null;
      if (input.locked)
        checkpointCheck(
          actor.attributes.允许移动 === 1 && actor.attributes.当前生命值 > 0,
          'UPGRADE_CHECKPOINT_LOCK',
        );
      const choices = input.choices.map((choice) => {
        const view = checkpointView(choice.view),
          talent = checkpointTalent(catalog, choice.talentId, view);
        return actor ? { talent, action: talent.行动, view } : { talentId: choice.talentId, view };
      });
      const record = {
        phase,
        actor,
        actorId: input.actorId,
        id: input.sessionId,
        boundToCurrentBody: input.boundToCurrentBody,
        attributes: actor?.attributes ?? null,
        initial: actor?.initialAttributes ?? null,
        permanent: actor?.permanentBuffs ?? null,
        inventory: actor?.inventory ?? null,
        equipment: actor?.equipment ?? null,
        selected: input.selected,
        consumed: input.consumed,
        consumedChoice: input.consumedChoice,
        receiptStatus: input.receiptStatus,
        retired: input.retired,
        locked: input.locked,
        choices,
        view: null,
      };
      if (actor) phase.records.set(actor, record);
      phase.recordOrder.push(record);
    }
    checkpointCheck(counter(data.remaining) && data.remaining > 0 && data.remaining === remaining(phase));
    phase.completion = new Promise((resolve) => {
      phase.resolve = resolve;
    });
  }
  // All validation/allocation precedes installation. No presentation, reward effect,
  // random draw or movement-lock increment is performed by this import.
  sequences.set(runtime, saved.sequence);
  awarded.set(runtime, { scope: runtime.state.world.所有地牢层 ?? runtime.state.world, rewards });
  receipts.set(runtime, histories);
  if (phase) {
    phases.set(runtime, phase);
    watchWorldUpgrade(runtime);
  }
  return true;
}

export function finishWorldUpgrade(runtime, actor, request) {
  if (isWorldTradeBusy(runtime)) return { used: false, code: 'BUSY' };
  const sessionId = ownValue(request, 'sessionId'),
    choiceId = ownValue(request, 'choiceId');
  const phase = phases.get(runtime),
    record = phase?.records.get(actor);
  if (record && record.id === sessionId && record.consumed) return { used: false, code: 'UPGRADE_SETTLED' };
  if (receiptFor(runtime, actor, sessionId)?.consumed) return { used: false, code: 'UPGRADE_SETTLED' };
  if (
    !record ||
    phase.busy ||
    record.retired ||
    record.selected !== null ||
    sessionId !== record.id ||
    typeof choiceId !== 'string'
  )
    return { used: false, code: 'STALE_UPGRADE' };
  if (!ownerCurrent(record)) {
    retireWorldUpgradeActor(runtime, actor);
    return { used: false, code: 'STALE_UPGRADE' };
  }
  const offered = record.choices.find((choice) => choice.view.choiceId === choiceId);
  if (!offered) return { used: false, code: 'INVALID_CHOICE' };
  if (
    runtime.data.玩家天赋池 !== phase.pool ||
    !phase.pool.includes(offered.talent) ||
    offered.action !== offered.talent.行动
  ) {
    closePhase(phase, 'talents-changed');
    return { used: false, code: 'STALE_UPGRADE' };
  }
  const presentation = new Set(),
    local = actor === getLocalActor(runtime);
  // Reserve both the ticket and this body's global reward BEFORE native effects. A throw can
  // preserve HP, inventory or world writes despite the feature's limited attribute rollback.
  record.consumed = true;
  record.consumedChoice = choiceId;
  record.receiptStatus = 'executing';
  phase.awarded.add(record.actorId);
  rememberReceipt(record);
  phase.busy = true;
  try {
    const applied = applyUpgradeTalent(actor, offered.talent, {
      applyTalent: (selected, talent) => {
        if (selected !== actor || !ownerCurrent(record)) throw new TypeError('Upgrade actor expired');
        const result = talent.行动(actor, {
          initializeCanvas: () => {
            if (local) presentation.add('initializeCanvas');
          },
          updateInterface: () => {
            if (local) presentation.add('updateInterface');
          },
          updateViewport: () => {
            if (local) presentation.add('updateViewport');
          },
        });
        if (
          !ownerCurrent(record) ||
          record.retired ||
          offered.action !== talent.行动 ||
          runtime.data.玩家天赋池 !== phase.pool
        )
          throw new TypeError('Upgrade actor or talent expired');
        return result;
      },
    });
    if (applied === false) {
      record.receiptStatus = 'refused';
      retireRecord(record);
      return { used: false, code: 'TALENT_REFUSED' };
    }
    record.selected = choiceId;
    record.receiptStatus = 'settled';
    rememberReceipt(record);
  } catch (error) {
    record.receiptStatus = 'partial-failure';
    rememberReceipt(record);
    retireRecord(record);
    throw error;
  } finally {
    phase.busy = false;
    publish(phase);
  }
  if (local && actor.attributes === record.attributes) {
    const actions = {
      initializeCanvas: () => runtime.rules.canvas.初始化canvas.call(void 0),
      updateInterface: () => runtime.rules.canvas.更新界面状态.call(void 0),
      updateViewport: () => runtime.rules.camera.更新视口.call(void 0),
    };
    for (const name of presentation) {
      try {
        actions[name]();
      } catch (error) {
        warn(runtime, 'Awarded upgrade presentation failed', error);
      }
    }
  }
  return { used: true, phaseId: phase.id, completed: phase.closed };
}

/** The real new-floor reward hook awaits the entire eligible party, not just the local click. */
export function showPartyUpgrade(runtime) {
  const actors = (runtime.players?.list() ?? []).filter((actor) => isMember(runtime, actor));
  const local = getLocalActor(runtime);
  if (!actors.some((actor) => actor !== local)) return runtime.rules.turns.显示升级界面.call(void 0);
  const result = beginWorldUpgrade(
    runtime,
    `floor:${runtime.state.world.当前层数}`,
    actors.map((actor) => actor.id),
  );
  if (!result.started) return Promise.resolve(false);
  const phase = phases.get(runtime),
    record = phase?.records.get(local);
  if (!phase || phase.id !== result.phaseId) return Promise.resolve(false);
  if (record && !record.retired && !record.view) {
    cancelLocalPlayerUpgrade(runtime);
    try {
      record.view = createAuthorityUpgradeView(
        runtime.platform.document,
        view(record),
        (choiceId) => finishWorldUpgrade(runtime, local, { sessionId: record.id, choiceId }).used,
        (callback) => runtime.platform.requestAnimationFrame.call(void 0, callback),
      );
    } catch (error) {
      closePhase(phase, 'presentation');
      warn(runtime, 'Upgrade view failed', error);
    }
  }
  return phase.completion;
}
