import { getItemOwner } from '../features/items/ownership.js';
import { validatePetEquipmentSlot, canEquipPetItem } from '../features/pets/equipment.js';
import { adoptWorldActorItem } from './world-actor-capabilities.js';
import { getWorldActorPet, isSupportedWorldActorPet } from './world-actor-pets.js';
import { itemDomainsFor, isWorldActor } from './actor-rules.js';
import { supportedWorldActorWeapons } from './world-actor-items.js';
import { isPetInventoryOperationBusy } from './world-actor-pet-items.js';
import { cloneHostData } from '../features/network/host-state-data.js';
import {
  isLegacyPetManagementView,
  petManagementWireLimits,
} from '../features/network/pet-management-state.js';
import { readPetManagementCheckpoint } from '../persistence/pet-management.js';

const sessions = new WeakMap(),
  states = new WeakMap(),
  restorePlans = new WeakMap();
let fallbackBirthSequence = 0;
const validId = (value) => typeof value === 'string' && value.length > 0 && value.length <= 256;

function birthFor(runtime) {
  const crypto = runtime.platform.crypto;
  if (typeof crypto?.getRandomValues === 'function') {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('');
  }
  // Small legacy test ports expose time but no crypto. This is not authentication and
  // never uses the game PRNG; real Browser/Node platforms always supply getRandomValues.
  if (runtime.nativeHost) throw new TypeError('Native pet management requires a crypto port');
  const now = runtime.platform.now?.() ?? runtime.platform.globals?.Date?.now?.();
  if (!Number.isSafeInteger(now) || now < 0 || !Number.isSafeInteger(fallbackBirthSequence + 1))
    throw new TypeError('Pet management namespace is unavailable');
  return now.toString(16).padStart(16, '0') + (++fallbackBirthSequence).toString(16).padStart(16, '0');
}

function installState(runtime, birth, sequence) {
  const state = { birth, sequence, records: new Set() };
  states.set(runtime, state);
  runtime.onDispose?.(() => {
    if (states.get(runtime) !== state) return;
    for (const session of [...state.records]) finish(session, false);
    states.delete(runtime);
  });
  return state;
}

function stateFor(runtime) {
  return states.get(runtime) ?? installState(runtime, birthFor(runtime), 0);
}

function formatFor(runtime, actor) {
  return runtime.nativeHost?.protocol?.petManagementFormat?.(actor?.id) ?? null;
}

function receipt(session, closed = false) {
  return {
    type: 'pet',
    viewVersion: 2,
    sessionId: session.sessionId,
    id: String(session.id),
    ...(closed ? { closed: true } : {}),
  };
}

function finish(session, emit = true) {
  if (sessions.get(session.actor) !== session) return;
  sessions.delete(session.actor);
  states.get(session.runtime)?.records.delete(session);
  if (session.locked) {
    session.locked = false;
    session.attributes.允许移动 = Math.max(0, session.attributes.允许移动 - 1);
  }
  if (emit)
    session.runtime.events?.emit?.('actor:interaction', {
      id: session.actor.id,
      data:
        formatFor(session.runtime, session.actor) === true
          ? receipt(session, true)
          : { type: 'pet', sessionId: session.sessionId, id: String(session.id), closed: true },
    });
}

function matches(session) {
  if (sessions.get(session.actor) !== session) return false;
  const { actor, pet, runtime, record } = session;
  const carried =
    !pet.是否已放置 && actor.inventory.get(session.id) === pet && !actor.activePets.includes(pet);
  const reachable =
    pet.是否已放置 &&
    pet.层数 === runtime.state.world.当前层数 &&
    actor.activePets.includes(pet) &&
    actor.inventory.get(session.id) !== pet &&
    Math.abs(actor.position.x - pet.x) + Math.abs(actor.position.y - pet.y) <= 1;
  return (
    session.frame.current() &&
    actor.attributes.当前生命值 > 0 &&
    record.current() &&
    pet.唯一标识 === session.id &&
    (carried || reachable)
  );
}

function current(session) {
  if (matches(session)) return true;
  finish(session);
  return false;
}

function equipmentChoices(session) {
  const { actor, runtime } = session;
  return [...actor.inventory.values()].filter(
    (item) =>
      item &&
      !item.是否隐藏 &&
      (!getItemOwner(item) || getItemOwner(item) === actor) &&
      (item instanceof runtime.types.武器类 ||
        item instanceof runtime.types.防御装备类 ||
        item.类型 === '饰品'),
  );
}

function view(session, check = true, compact = formatFor(session.runtime, session.actor) === true) {
  if (compact) {
    if (check) session.frame.check();
    return receipt(session);
  }
  const { pet, runtime } = session,
    data = pet.自定义数据;
  const slots = Object.entries(data.get('装备') ?? {}).filter(
    ([slot]) => !validatePetEquipmentSlot(pet, slot),
  );
  const choices = equipmentChoices(session);
  const result = {
    type: 'pet',
    sessionId: session.sessionId,
    id: String(session.id),
    title: pet.名称,
    deployed: pet.是否已放置 === true,
    health: data.get('当前生命值'),
    maximumHealth: data.get('最大生命值'),
    level: data.get('等级'),
    experience: data.get('经验值'),
    requiredExperience: data.get('升级所需经验'),
    upgradeGold: data.get('升级所需金币'),
    dormant: data.get('休眠中') === true,
    slots: slots.map(([slot, item]) => ({
      slot,
      id: item?.唯一标识?.toString() ?? null,
      name: item?.名称 ?? null,
    })),
    equipment: choices.map((item) => ({
      id: String(item.唯一标识),
      name: item.名称,
      type:
        item instanceof runtime.types.武器类
          ? '武器'
          : item instanceof runtime.types.防御装备类
            ? '防具'
            : '饰品',
    })),
    skills: (data.get('技能') ?? []).map((skill) => ({ name: skill.名称, level: skill.等级 })),
  };
  if (check) session.frame.check();
  return result;
}

export function getWorldActorPetInteraction(runtime, actor) {
  const session = sessions.get(actor);
  return session?.runtime === runtime && current(session) ? view(session) : null;
}

/** Snapshot projection only: expired sessions/locks are never retired by a read. */
export function peekWorldActorPetInteraction(
  runtime,
  actor,
  { compact = formatFor(runtime, actor) === true } = {},
) {
  const session = sessions.get(actor);
  if (session?.runtime !== runtime || session.busy || !session.locked || !matches(session)) return null;
  const result = view(session, false, compact);
  return session.locked && !session.busy && matches(session) ? result : null;
}

export function cancelWorldActorPetInteraction(runtime, actor, pet) {
  const session = sessions.get(actor);
  if (session?.runtime === runtime && (!pet || session.pet === pet)) finish(session);
}

export function cancelWorldActorPetInteractions(runtime) {
  for (const session of [...(states.get(runtime)?.records ?? [])]) finish(session);
}

function representableLegacy(session) {
  try {
    const data = view(session, false, false);
    return isLegacyPetManagementView(data) && Boolean(cloneHostData(data, petManagementWireLimits));
  } catch {
    return false;
  }
}

/** A genuine authority mutation/cadence boundary, never a snapshot/getter cleanup. Pets keep
 * their native AI/knockback; a no-longer-reachable management cursor releases only its own lock.
 */
export function sweepWorldActorPetInteractions(runtime) {
  let changed = false;
  for (const session of [...(states.get(runtime)?.records ?? [])]) {
    if (session.busy) continue;
    if (!matches(session) || (formatFor(runtime, session.actor) === false && !representableLegacy(session))) {
      finish(session);
      changed = true;
    }
  }
  return changed;
}

export function beginWorldActorPetInteraction(runtime, record) {
  const { actor, pet } = record,
    previous = sessions.get(actor);
  if (previous && current(previous)) return false;
  if (!(actor.attributes.当前生命值 > 0) || actor.attributes.允许移动 > 0) return false;
  const session = {
    runtime,
    actor,
    pet,
    record,
    frame: record.capture(),
    id: pet.唯一标识,
    attributes: actor.attributes,
    busy: false,
    locked: false,
  };
  const state = stateFor(runtime),
    sequence = state.sequence + 1;
  if (!Number.isSafeInteger(sequence) || sequence < 1 || !validId(String(session.id))) return false;
  session.number = sequence;
  session.sessionId = `pet:${state.birth}:${sequence.toString(36)}`;
  // No lease/payment has been acquired yet. Old recipients must never leave an invisible lock.
  if (formatFor(runtime, actor) === false && !representableLegacy(session)) return false;
  state.sequence = sequence;
  sessions.set(actor, session);
  state.records.add(session);
  if (!current(session)) return false;
  session.attributes.允许移动 += 1;
  session.locked = true;
  try {
    runtime.events?.emit?.('actor:interaction', { id: actor.id, data: view(session) });
    return current(session);
  } catch (error) {
    finish(session);
    throw error;
  }
}

function selectEquipment(session, payload) {
  if (!validId(payload.itemId) || validatePetEquipmentSlot(session.pet, payload.slot)) return null;
  const item = equipmentChoices(session).find((value) => String(value.唯一标识) === payload.itemId);
  if (!item || !canEquipPetItem(payload.slot, item, session.runtime.types)) return null;
  if (
    payload.slot === '武器' &&
    !supportedWorldActorWeapons.some(
      (name) => Object.getPrototypeOf(item) === session.runtime.types[name]?.prototype,
    )
  )
    return null;
  // The native command first unequips the old item. A full visible backpack must not cause the
  // old hidden item to be overwritten when that unequip refuses; leave both items untouched.
  if (
    session.pet.自定义数据.get('装备')?.[payload.slot] &&
    [...session.actor.inventory.values()].filter((value) => !value.是否隐藏).length >=
      session.actor.inventoryCapacity
  )
    return null;
  session.frame.check();
  return item;
}

function applyCommand(session, payload) {
  const { runtime, actor, pet, record } = session,
    command = payload.command;
  if (command === 'deploy' || command === 'recall') {
    if (pet.是否已放置 !== (command === 'recall')) return false;
    record.method('放出或召回')();
    return pet.是否已放置 === (command === 'deploy');
  }
  if (command === 'upgrade') {
    const before = pet.自定义数据.get('等级');
    record.method('升级')();
    return pet.自定义数据.get('等级') === before + 1;
  }
  if (command === 'equip') {
    const item = selectEquipment(session, payload);
    if (!item) return false;
    adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
    record.method('装备物品')(item, payload.slot);
    return pet.自定义数据.get('装备')?.[payload.slot] === item;
  }
  if (command === 'unequip' && !validatePetEquipmentSlot(pet, payload.slot)) {
    if (!pet.自定义数据.get('装备')?.[payload.slot]) return false;
    record.method('卸下装备')(payload.slot);
    return pet.自定义数据.get('装备')?.[payload.slot] === null;
  }
  return false;
}

/** One session accepts one successful mutation. Retries/replays cannot pay or toggle twice. */
export function confirmWorldActorPetInteraction(runtime, actor, payload) {
  const session = sessions.get(actor);
  if (
    !payload ||
    session?.runtime !== runtime ||
    session.sessionId !== payload.sessionId ||
    session.busy ||
    !current(session)
  )
    return { used: false };
  if (payload.cancel === true || payload.command === 'close') {
    finish(session);
    return { used: true, closed: true };
  }
  session.busy = true;
  try {
    const used = applyCommand(session, payload);
    if (used) finish(session);
    else if (current(session))
      runtime.events?.emit?.('actor:interaction', { id: actor.id, data: view(session) });
    return { used };
  } catch (error) {
    finish(session);
    if (error !== session.record.expired) throw error;
    return { used: false };
  } finally {
    session.busy = false;
  }
}

/** Deployed pets have left the backpack, but only their own reachable roster can reopen them. */
export function useWorldActorPet(runtime, actor, pet) {
  const record = getWorldActorPet(runtime, pet);
  if (!record || record.actor !== actor || !record.current()) return { used: false };
  const existing = sessions.get(actor);
  if (existing && current(existing)) return { used: false };
  const result = pet.使用();
  const opened = sessions.get(actor);
  return { used: result === true && opened?.runtime === runtime && matches(opened) };
}

const requireSnapshot = (value, message) => {
  if (!value)
    throw Object.assign(new TypeError('Host checkpoint: pet management ' + message), {
      code: 'CHECKPOINT_PET_MANAGEMENT_STATE',
    });
};

function sourceFor(session) {
  const { actor, pet, runtime } = session;
  const carried = actor.inventory.get(session.id) === pet,
    deployed = actor.activePets.includes(pet);
  requireSnapshot(carried !== deployed && pet.是否已放置 === deployed, 'membership is not exclusive');
  if (deployed)
    requireSnapshot(
      pet.层数 === runtime.state.world.当前层数 &&
        Number.isInteger(pet.x) &&
        Number.isInteger(pet.y) &&
        Boolean(runtime.state.world.地牢?.[pet.y]?.[pet.x]) &&
        Math.abs(actor.position.x - pet.x) + Math.abs(actor.position.y - pet.y) <= 1,
      'deployed pet is not reachable on this floor',
    );
  requireSnapshot(
    !runtime.players
      .list()
      .some(
        (body) =>
          body !== actor &&
          (body.activePets.includes(pet) ||
            [...body.inventory.values(), ...body.equipment.values()].includes(pet)),
      ),
    'pet belongs to more than one body',
  );
  return carried ? 'carried' : 'deployed';
}

function assertSession(session, { indexed = true } = {}) {
  const { actor, pet, runtime, record } = session;
  requireSnapshot(
    !runtime.disposed &&
      isWorldActor(runtime, actor) &&
      isSupportedWorldActorPet(runtime, pet) &&
      getWorldActorPet(runtime, pet) === record &&
      record.runtime === runtime &&
      record.actor === actor &&
      record.pet === pet &&
      getItemOwner(pet) === actor &&
      pet.自定义数据 === record.data &&
      session.attributes === actor.attributes &&
      pet.唯一标识 === session.id &&
      record.current() &&
      session.frame.current() &&
      actor.attributes.当前生命值 > 0 &&
      actor.attributes.允许移动 === 1 &&
      session.locked &&
      !session.busy &&
      !record.frame &&
      !record.pending.size &&
      !record.executing.size &&
      !record.allowed.size &&
      !record.relocation.active &&
      !isPetInventoryOperationBusy(pet),
    'session is busy, stale or no longer owns exactly one lock',
  );
  if (indexed)
    requireSnapshot(
      sessions.get(actor) === session && states.get(runtime)?.records.has(session) && matches(session),
      'session registry changed',
    );
  const source = sourceFor(session),
    gear = pet.自定义数据.get('装备');
  requireSnapshot(gear && typeof gear === 'object' && !Array.isArray(gear), 'equipment graph is missing');
  const used = new Set();
  for (const [slot, item] of Object.entries(gear)) {
    requireSnapshot(!validatePetEquipmentSlot(pet, slot), 'equipment slot is not canonical');
    if (item === null) continue;
    const owner = getItemOwner(item),
      passiveAccessory =
        item &&
        slot.startsWith('饰品') &&
        item.类型 === '饰品' &&
        !(item instanceof runtime.types.武器类) &&
        !(item instanceof runtime.types.防御装备类);
    // Native passive accessories have no execution domain to replay. Their exact private
    // hidden-inventory membership proves ownership; a foreign binding is still forbidden.
    requireSnapshot(
      item &&
        !used.has(item) &&
        item !== pet &&
        item.是否隐藏 === true &&
        actor.inventory.get(item.唯一标识) === item &&
        (owner === actor || (passiveAccessory && owner === undefined)) &&
        canEquipPetItem(slot, item, runtime.types),
      'equipment is not uniquely owned hidden gear',
    );
    used.add(item);
  }
  return source;
}

/** Pure capture. Dangling/busy records are a save barrier, not a request to unlock or repair. */
export function snapshotWorldActorPetInteractions(runtime) {
  const state = stateFor(runtime),
    records = [];
  for (const actor of runtime.players.list()) {
    const session = sessions.get(actor);
    requireSnapshot(session?.runtime !== runtime || state.records.has(session), 'unindexed session');
  }
  for (const session of state.records) {
    const source = assertSession(session);
    records.push({
      actorId: session.actor.id,
      petId: String(session.id),
      number: session.number,
      sessionId: session.sessionId,
      floor: runtime.state.world.当前层数,
      source,
      open: true,
      locked: true,
    });
  }
  return readPetManagementCheckpoint({ version: 1, birth: state.birth, sequence: state.sequence, records });
}

/** Resolve only against fully restored real bodies/items. No native command, lock increment,
 * callback or old runtime frame is replayed; the token is inert until the final install step.
 */
export function prepareWorldActorPetInteractionsRestore(runtime, host, saved, { actors, items }) {
  requireSnapshot(
    runtime.nativeHost === host &&
      !host.closed &&
      !runtime.disposed &&
      actors instanceof Map &&
      items instanceof Map &&
      !states.get(runtime)?.records.size &&
      (states.get(runtime)?.sequence ?? 0) === 0,
    'restore authority is not fresh',
  );
  const data = readPetManagementCheckpoint(saved),
    entries = [];
  for (const row of data.records) {
    const actor = actors.get(row.actorId),
      pet = items.get(row.petId),
      record = pet && getWorldActorPet(runtime, pet);
    requireSnapshot(
      actor && pet && record && !sessions.has(actor) && runtime.state.world.当前层数 === row.floor,
      'restore source is unresolved or occupied',
    );
    const session = {
      runtime,
      actor,
      pet,
      record,
      frame: record.capture(),
      id: pet.唯一标识,
      attributes: actor.attributes,
      busy: false,
      locked: true,
      number: row.number,
      sessionId: row.sessionId,
    };
    requireSnapshot(
      assertSession(session, { indexed: false }) === row.source && String(session.id) === row.petId,
      'restore membership changed',
    );
    entries.push(session);
  }
  const token = Object.freeze({});
  restorePlans.set(token, { runtime, host, data, entries, world: runtime.state.world });
  return token;
}

export function restoreWorldActorPetInteractions(runtime, host, token) {
  const plan = restorePlans.get(token);
  requireSnapshot(
    plan &&
      plan.runtime === runtime &&
      plan.host === host &&
      runtime.nativeHost === host &&
      !host.closed &&
      !runtime.disposed &&
      runtime.state.world === plan.world &&
      !states.get(runtime)?.records.size &&
      (states.get(runtime)?.sequence ?? 0) === 0,
    'restore token expired',
  );
  for (const session of plan.entries) {
    requireSnapshot(!sessions.has(session.actor), 'restore actor already has a cursor');
    assertSession(session, { indexed: false });
  }
  // All fallible graph validation is complete before the registry is installed.
  const state = installState(runtime, plan.data.birth, plan.data.sequence);
  for (const session of plan.entries) {
    sessions.set(session.actor, session);
    state.records.add(session);
  }
  restorePlans.delete(token);
  return true;
}
