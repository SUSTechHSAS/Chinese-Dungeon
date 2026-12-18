import {
  getItemOwner,
  bindItemContext,
  resolveItemDomain,
  releaseItemContext,
} from '../features/items/ownership.js';
import { registerPetExecutionCheck } from '../features/pets/execution-check.js';
import { retireActorStatusEffect, getStatusContext } from '../features/player/actor-status-effect.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { itemDomainsFor, isWorldActor } from './actor-rules.js';
import { createWorldActorPetDomains } from './world-actor-pet-ports.js';
import { createWorldActorProjectileContext } from './world-actor-projectiles.js';
import {
  beginWorldActorPetInteraction,
  cancelWorldActorPetInteraction,
} from './world-actor-pet-interactions.js';
import { createWorldEntityRelocation } from './world-entity-relocation.js';
import { isPetInventoryOperationBusy } from './world-actor-pet-items.js';
import { shouldTickWorldSurvivalSource } from './world-survival-stone.js';
import { isWorldActorPresent } from './world-actor-presence.js';

const states = new WeakMap();
const installedMethods = new WeakMap();
const petSetSize = Object.getOwnPropertyDescriptor(Set.prototype, 'size').get;
const petMapGet = Map.prototype.get,
  petWeakMapGet = WeakMap.prototype.get,
  invalidAnimationTable = Symbol('invalid pet animation table');

function readPetAnimationTable(table, pet) {
  const prototype = table && Object.getPrototypeOf(table),
    get = prototype === Map.prototype ? petMapGet : prototype === WeakMap.prototype ? petWeakMapGet : null;
  if (!get || Object.getOwnPropertyDescriptor(prototype, 'get')?.value !== get) return invalidAnimationTable;
  const field = Object.getOwnPropertyDescriptor(table, 'get');
  if (field && (!Object.hasOwn(field, 'value') || field.value !== get)) return invalidAnimationTable;
  try {
    return get.call(table, pet);
  } catch {
    return invalidAnimationTable;
  }
}
export const supportedWorldActorPets = Object.freeze(['宠物', '马', '熊猫', '火蜥蜴', '水母', '小书魔']);
export const nativeWorldActorPetMethods = [
  '使用',
  '放出或召回',
  '尝试互动',
  '寻找可拾取物品',
  '寻找可食用的物品',
  '执行回合AI',
  '攻击',
  '寻找最近怪物目标',
  '移动到',
  '瞬移到玩家身旁',
  '当玩家攻击',
  '当玩家被攻击',
  '受伤',
  '进入休眠',
  '恢复生命值',
  '升级',
  '获得经验',
  '装备物品',
  '卸下装备',
  '触发技能',
  '更新宠物管理窗口',
];
const deployedMethods = new Set([
  '执行回合AI',
  '攻击',
  '寻找可拾取物品',
  '寻找可食用的物品',
  '寻找最近怪物目标',
  '移动到',
]);
const passiveMethods = new Set(['受伤', '进入休眠', '更新宠物管理窗口']);

export function isSupportedWorldActorPet(runtime, pet) {
  return (
    typeof pet?.放出或召回 === 'function' &&
    typeof pet?.执行回合AI === 'function' &&
    supportedWorldActorPets.some(
      (name) =>
        typeof runtime.types[name] === 'function' &&
        Object.getPrototypeOf(pet) === runtime.types[name].prototype,
    )
  );
}

function stateFor(runtime) {
  let state = states.get(runtime);
  if (state) return state;
  state = { records: new WeakMap(), actors: new WeakMap(), active: new Set(), disposed: false };
  states.set(runtime, state);
  const off = runtime.events?.on?.('team:arrived', () => moveWorldActorPetsToFloor(runtime));
  const offRemove = runtime.players.onRemove?.((actor) => cancelWorldActorPets(runtime, actor));
  const offDown = runtime.events?.on?.('actor:down', ({ id }) => {
    for (const record of state.active) if (record.actor.id === id) suspend(record);
  });
  runtime.onDispose?.(() => {
    state.disposed = true;
    cancelWorldActorPets(runtime);
    off?.();
    offRemove?.();
    offDown?.();
  });
  return state;
}

export function getWorldActorPet(runtime, pet) {
  return states.get(runtime)?.records.get(pet) ?? null;
}

function captureOwner(runtime, actor, base) {
  const directory = runtime.players;
  const attributes = actor.attributes,
    position = actor.position,
    inventory = actor.inventory,
    equipment = actor.equipment,
    activePets = actor.activePets,
    petStatuses = actor.petStatuses,
    activeScrolls = actor.activeScrolls;
  return () =>
    runtime.players === directory &&
    isWorldActor(runtime, actor) &&
    itemDomainsFor(runtime, actor) === base &&
    actor.attributes === attributes &&
    actor.position === position &&
    actor.inventory === inventory &&
    actor.equipment === equipment &&
    actor.activePets === activePets &&
    actor.petStatuses === petStatuses &&
    actor.activeScrolls === activeScrolls;
}

function captureFrame(record) {
  const { runtime, actor, pet } = record,
    world = runtime.state.world;
  const dungeon = world.地牢,
    dungeonSize = world.地牢大小,
    floor = world.当前层数,
    monsterStatuses = world.怪物状态表,
    monsterAnimations = world.怪物动画状态,
    roomMap = world.房间地图,
    rooms = world.房间列表;
  const visited = actor.visitedRooms,
    revealed = actor.revealedCells;
  const epoch = record.epoch;
  const ownerCurrent = () =>
    record.ownerCurrent() &&
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.地牢大小 === dungeonSize &&
    world.当前层数 === floor &&
    world.怪物状态表 === monsterStatuses &&
    world.怪物动画状态 === monsterAnimations &&
    world.房间地图 === roomMap &&
    world.房间列表 === rooms &&
    actor.visitedRooms === visited &&
    actor.revealedCells === revealed;
  const frame = {
    world,
    pet,
    epoch,
    ownerCurrent,
    current: () => ownerCurrent() && record.current() && record.epoch === epoch && !record.relocation?.active,
    check: () => {
      if (!frame.current()) throw record.expired;
    },
  };
  frame.check.current = frame.current;
  frame.check.isExpired = (error) => error === record.expired;
  return frame;
}

function validMembership(record) {
  const { runtime, actor, pet } = record,
    id = pet.唯一标识;
  const carried = actor.inventory.get(id) === pet,
    deployed = actor.activePets.includes(pet);
  return (
    (pet.是否已放置 ? deployed && !carried : carried && !deployed) &&
    !runtime.players
      .list()
      .some(
        (body) =>
          body !== actor && (body.activePets.includes(pet) || [...body.inventory.values()].includes(pet)),
      )
  );
}

function mayRun(record, name) {
  if (
    shouldTickWorldSurvivalSource(record.runtime, record.pet) === false ||
    isPetInventoryOperationBusy(record.pet) ||
    record.relocation?.active ||
    !record.current() ||
    !validMembership(record)
  )
    return false;
  const { actor, pet, runtime } = record;
  if (!isWorldActorPresent(runtime, actor)) {
    suspend(record);
    return false;
  }
  if (!passiveMethods.has(name) && !(actor.attributes.当前生命值 > 0)) return false;
  if (actor.attributes.当前生命值 > 0) record.suspended = false;
  if (deployedMethods.has(name)) return pet.是否已放置 && pet.层数 === runtime.state.world.当前层数;
  if (name === '当玩家攻击' || name === '当玩家被攻击') return getActiveEquipment(actor).includes(pet);
  return true;
}

function fallback(name, args) {
  return name === '当玩家被攻击' ? args[0] : undefined;
}

function execute(record, name, method, args, trusted = false) {
  if (record.executing.has(name) || (record.frame && !trusted && !record.allowed.has(name)))
    return fallback(name, args);
  const root = !record.frame;
  if (root && !mayRun(record, name)) return fallback(name, args);
  const previous = record.frame,
    placed = record.pet.是否已放置;
  if (root) record.frame = captureFrame(record);
  record.executing.add(name);
  try {
    record.check();
    const result = Reflect.apply(method, record.pet, args);
    record.check();
    if (root && !validMembership(record)) throw record.expired;
    return result;
  } catch (error) {
    if (error !== record.expired) throw error;
    if (!record.current()) record.retire();
    return fallback(name, args);
  } finally {
    record.executing.delete(name);
    if (root) {
      record.frame = previous;
      if (placed !== record.pet.是否已放置) record.invalidateDeferred();
    }
  }
}

function prepareMethods(record, previous = null) {
  const { pet } = record;
  const entries = [];
  for (const name of nativeWorldActorPetMethods) {
    const saved = previous?.entries.find((entry) => entry.name === name);
    const method = previous ? saved?.method : pet[name];
    if (typeof method !== 'function') continue;
    const descriptor = previous ? saved.descriptor : Object.getOwnPropertyDescriptor(pet, name);
    const wrapper = function (...args) {
      return execute(record, name, method, args);
    };
    record.originals.set(name, { method, wrapper, descriptor });
    entries.push(
      Object.freeze({
        name,
        method,
        wrapper,
        descriptor: descriptor && Object.freeze({ ...descriptor }),
        installed: Object.freeze({
          configurable: true,
          writable: true,
          enumerable: Object.getOwnPropertyDescriptor(pet, name)?.enumerable ?? false,
          value: wrapper,
        }),
      }),
    );
  }
  let prototype = pet;
  while (prototype && !Object.getOwnPropertyDescriptor(prototype, '移动距离'))
    prototype = Object.getPrototypeOf(prototype);
  record.movementGetter = previous
    ? previous.movementGetter
    : Object.getOwnPropertyDescriptor(prototype ?? {}, '移动距离')?.get;
  const prepared = Object.freeze({
    entries: Object.freeze(entries),
    movementGetter: record.movementGetter,
    relocation: record.relocation,
    relocationActive: Object.getOwnPropertyDescriptor(record.relocation, 'active')?.get,
    pending: record.pending,
    executing: record.executing,
    allowed: record.allowed,
    animations: record.animations,
  });
  installedMethods.set(record, prepared);
  return prepared;
}

function installMethods(record) {
  for (const entry of prepareMethods(record).entries)
    Object.defineProperty(record.pet, entry.name, entry.installed);
}

function retire(record, release = false) {
  if (!record.retired) {
    record.retired = true;
    record.state.active.delete(record);
    record.state.actors.get(record.actor)?.delete(record);
    record.invalidateDeferred();
    cancelWorldActorPetInteraction(record.runtime, record.actor, record.pet);
    const { pet, statuses, activePets } = record;
    const status = statuses.get(pet);
    if (getStatusContext(status)?.actor === record.actor && status.关联怪物 === pet) {
      retireActorStatusEffect(status);
      statuses.delete(pet);
    }
    for (const [table, value] of record.animations) if (table.get(pet) === value) table.delete(pet);
    record.animations.clear();
    if (getItemOwner(pet) === record.actor && pet.自定义数据 === record.data && pet.唯一标识 === record.id) {
      for (let index = activePets.length - 1; index >= 0; index--)
        if (activePets[index] === pet) activePets.splice(index, 1);
      if (pet.是否已放置) {
        pet.是否已放置 = false;
        pet.x = null;
        pet.y = null;
      }
    }
  }
  if (release) {
    record.removeCheck();
    for (const [name, entry] of record.originals) {
      if (Object.getOwnPropertyDescriptor(record.pet, name)?.value !== entry.wrapper) continue;
      if (entry.descriptor) Object.defineProperty(record.pet, name, entry.descriptor);
      else delete record.pet[name];
    }
  }
}

function schedule(record, callback, delay) {
  record.check();
  if (!isWorldActorPresent(record.runtime, record.actor) || !(record.actor.attributes.当前生命值 > 0)) {
    suspend(record);
    return null;
  }
  const frame = record.frame ?? captureFrame(record);
  let handle;
  const run = () => {
    record.pending.delete(handle);
    if (!isWorldActorPresent(record.runtime, record.actor) || !(record.actor.attributes.当前生命值 > 0)) {
      suspend(record);
      return;
    }
    if (record.suspended) return;
    if (!frame.current() || record.frame || !(record.actor.attributes.当前生命值 > 0)) return;
    record.frame = frame;
    try {
      callback();
      frame.check();
    } catch (error) {
      if (error !== record.expired) throw error;
    } finally {
      record.frame = null;
    }
  };
  handle = record.runtime.platform.setTimeout(run, delay);
  record.pending.add(handle);
  record.check();
  return handle;
}

function statusType(record) {
  record.check();
  const frame = record.frame ?? captureFrame(record);
  if (frame.Status) return frame.Status;
  const Base = createWorldActorProjectileContext(record.runtime, record.actor).createStatusType();
  frame.Status = class extends Base {
    constructor(...args) {
      frame.check();
      super(...args);
      frame.check();
    }
    更新状态() {
      if (frame.ownerCurrent()) return super.更新状态();
    }
    移除状态() {
      if (frame.ownerCurrent()) return super.移除状态();
    }
  };
  return frame.Status;
}

function createRecord(runtime, actor, pet, base, state) {
  const ownerCurrent = captureOwner(runtime, actor, base);
  const record = {
    runtime,
    actor,
    pet,
    base,
    state,
    ownerCurrent,
    data: pet.自定义数据,
    id: pet.唯一标识,
    activePets: actor.activePets,
    statuses: actor.petStatuses,
    frame: null,
    epoch: 0,
    pendingArrival: false,
    retired: false,
    pending: new Set(),
    allowed: new Set(),
    executing: new Set(),
    originals: new Map(),
    animations: new Map(),
    expired: new TypeError('Pet actor or world lifetime changed'),
  };
  record.current = () =>
    !record.retired &&
    !state.disposed &&
    ownerCurrent() &&
    getItemOwner(pet) === actor &&
    pet.自定义数据 === record.data &&
    pet.唯一标识 === record.id &&
    resolveItemDomain(pet, 'petManagement', () => null)?.ports === record.domains.petManagement;
  record.check = () => {
    // A physical callback may lose its owner before the queued departure cleanup reaches this
    // FIFO. Retire that execution epoch, not the retained pet's identity/status/save graph.
    if (record.frame && !isWorldActorPresent(runtime, actor)) suspend(record);
    if (!(record.frame ? record.frame.current() : record.current())) throw record.expired;
  };
  record.guard = (method) =>
    function (...args) {
      record.check();
      const value = Reflect.apply(method, this, args);
      record.check();
      return value;
    };
  record.allow = (names, run) => {
    const added = names.filter((name) => !record.allowed.has(name));
    for (const name of added) record.allowed.add(name);
    try {
      return run();
    } finally {
      for (const name of added) record.allowed.delete(name);
    }
  };
  record.method =
    (name) =>
    (...args) => {
      const method = record.originals.get(name)?.method ?? pet[name];
      return execute(record, name, method, args, true);
    };
  record.readMovementDistance = () => {
    record.check();
    const result = Reflect.apply(record.movementGetter, pet, []);
    record.check();
    return result;
  };
  record.retire = (release) => retire(record, release);
  record.invalidateDeferred = () => {
    record.epoch++;
    for (const handle of record.pending) runtime.platform.clearTimeout?.(handle);
    record.pending.clear();
  };
  record.schedule = (callback, delay) => schedule(record, callback, delay);
  record.statusType = () => statusType(record);
  record.openInteraction = () => beginWorldActorPetInteraction(runtime, record);
  record.closeInteraction = () => cancelWorldActorPetInteraction(runtime, actor, pet);
  record.capture = () => captureFrame(record);
  return record;
}

/** An admitted native pet retains its original methods behind a scoped execution boundary. */
export function bindWorldActorPet(runtime, actor, pet, base) {
  if (!isSupportedWorldActorPet(runtime, pet) || getItemOwner(pet)) return null;
  const state = stateFor(runtime),
    record = createRecord(runtime, actor, pet, base, state);
  record.relocation = createWorldEntityRelocation(runtime, pet, {
    kind: 'pet',
    current: () => record.current(),
    present: () =>
      record.current() &&
      validMembership(record) &&
      pet.是否已放置 &&
      pet.层数 === runtime.state.world.当前层数,
    busy: () => record.frame !== null,
    retire: () => record.retire(),
  });
  record.relocate = (x, y, check) => record.relocation.move(x, y, check);
  record.domains = createWorldActorPetDomains(runtime, actor, pet, base, record);
  bindItemContext(pet, actor, record.domains);
  installMethods(record);
  record.removeCheck = registerPetExecutionCheck(pet, (selected) => {
    if (selected !== actor) throw record.expired;
    record.check();
  });
  state.records.set(pet, record);
  state.active.add(record);
  if (!state.actors.has(actor)) state.actors.set(actor, new Set());
  state.actors.get(actor).add(record);
  return record;
}

function selectRespawnPets(runtime, actor, state, base) {
  const candidates = new Set([...actor.inventory.values(), ...actor.equipment.values(), ...actor.activePets]);
  const selected = [];
  for (const pet of candidates) {
    if (!pet || typeof runtime.types.宠物 !== 'function' || !(pet instanceof runtime.types.宠物)) continue;
    const record = state?.records.get(pet),
      installed = record && installedMethods.get(record);
    if (
      !isSupportedWorldActorPet(runtime, pet) ||
      !record ||
      !installed ||
      record.actor !== actor ||
      record.runtime !== runtime ||
      record.base !== base ||
      !record.current() ||
      !validMembership(record) ||
      record.frame ||
      record.relocation.active ||
      record.executing.size ||
      record.allowed.size ||
      isPetInventoryOperationBusy(pet)
    )
      return null;
    const status = actor.petStatuses.get(pet) ?? null,
      context = status && getStatusContext(status);
    if (status && (!context || context.actor !== actor || context.authoritative || status.关联怪物 !== pet))
      return null;
    const fields = Object.getOwnPropertyDescriptors(pet);
    if (Object.values(fields).some((descriptor) => !Object.hasOwn(descriptor, 'value'))) return null;
    selected.push({ record, installed, status, fields });
  }
  if (
    actor.activePets.some((pet) => !selected.some(({ record }) => record.pet === pet)) ||
    [...(state?.actors.get(actor) ?? [])].some(
      (record) => !record.retired && !selected.some((source) => source.record === record),
    )
  )
    return null;
  return selected;
}

function renewRespawnPets(runtime, actor, state, base, selected) {
  for (const { record: previous, installed, status } of selected) {
    const pet = previous.pet,
      fresh = createRecord(runtime, actor, pet, base, state);
    fresh.relocation = createWorldEntityRelocation(runtime, pet, {
      kind: 'pet',
      current: () => fresh.current(),
      present: () =>
        fresh.current() &&
        validMembership(fresh) &&
        pet.是否已放置 &&
        pet.层数 === runtime.state.world.当前层数,
      busy: () => fresh.frame !== null,
      retire: () => fresh.retire(),
    });
    fresh.relocate = (x, y, check) => fresh.relocation.move(x, y, check);
    fresh.domains = createWorldActorPetDomains(runtime, actor, pet, base, fresh);
    const replacements = prepareMethods(fresh, installed);
    previous.removeCheck();
    // These native WeakMap changes are synchronous; old wrappers remain retired throughout.
    if (!releaseItemContext(pet, actor)) throw new TypeError('Respawn pet binding changed');
    bindItemContext(pet, actor, fresh.domains);
    for (const entry of replacements.entries) Object.defineProperty(pet, entry.name, entry.installed);
    fresh.removeCheck = registerPetExecutionCheck(pet, (selectedActor) => {
      if (selectedActor !== actor) throw fresh.expired;
      fresh.check();
    });
    state.records.set(pet, fresh);
    state.active.add(fresh);
    if (!state.actors.has(actor)) state.actors.set(actor, new Set());
    state.actors.get(actor).add(fresh);
    if (status) {
      const next = fresh.statusType().restoreLive(pet, status);
      retireActorStatusEffect(status);
      actor.petStatuses.set(pet, next);
    }
    if (!fresh.current() || !validMembership(fresh)) throw new TypeError('Respawn pet renewal failed');
  }
}

/** Keep real carried/deployed pets over a native owner rebuild, without recall or source replay. */
export function captureWorldActorRespawnPets(runtime, actor) {
  if (!isWorldActor(runtime, actor)) return null;
  const state = states.get(runtime),
    base = itemDomainsFor(runtime, actor),
    previousAttributes = actor.attributes;
  const roots = ['position', 'inventory', 'equipment', 'activePets', 'petStatuses', 'activeScrolls'].map(
    (key) => [key, actor[key]],
  );
  const selected = selectRespawnPets(runtime, actor, state, base);
  if (!selected) return null;
  let retired = false,
    renewed = false;
  const stable = (attributes) =>
    !runtime.disposed &&
    isWorldActor(runtime, actor) &&
    itemDomainsFor(runtime, actor) === base &&
    actor.attributes === attributes &&
    roots.every(([key, value]) => actor[key] === value) &&
    selected.every(
      ({ record, installed, status, fields }) =>
        states.get(runtime) === state &&
        state.records.get(record.pet) === record &&
        getItemOwner(record.pet) === actor &&
        record.pet.自定义数据 === record.data &&
        record.pet.唯一标识 === record.id &&
        validMembership(record) &&
        actor.petStatuses.get(record.pet) === (status ?? undefined) &&
        Reflect.ownKeys(fields).length === Reflect.ownKeys(record.pet).length &&
        Reflect.ownKeys(fields).every((key) =>
          samePetDescriptor(fields[key], Object.getOwnPropertyDescriptor(record.pet, key)),
        ) &&
        installed.entries.every(
          (entry) => inheritedPetDescriptor(record.pet, entry.name)?.value === entry.method,
        ),
    );
  const current = () =>
    !retired &&
    !renewed &&
    stable(previousAttributes) &&
    selected.every(
      ({ record }) =>
        record.current() &&
        !record.frame &&
        !record.relocation.active &&
        !record.executing.size &&
        !record.allowed.size &&
        !isPetInventoryOperationBusy(record.pet),
    );
  if (!current()) return null;
  return Object.freeze({
    current,
    retire() {
      if (!current()) throw new TypeError('Respawn pet source changed');
      retired = true;
      for (const { record } of selected) {
        // Do not call normal retire: it recalls live pets and removes their statuses/placement.
        record.retired = true;
        state.active.delete(record);
        state.actors.get(actor)?.delete(record);
        record.invalidateDeferred();
        record.closeInteraction();
        for (const [table, value] of record.animations)
          if (table.get(record.pet) === value) table.delete(record.pet);
        record.animations.clear();
      }
    },
    renew() {
      if (!retired || renewed || actor.attributes === previousAttributes || !stable(actor.attributes))
        throw new TypeError('Respawn pet owner rebuild changed');
      renewed = true;
      renewRespawnPets(runtime, actor, state, base, selected);
    },
  });
}

const samePetDescriptor = (left, right) =>
  left === undefined
    ? right === undefined
    : right !== undefined &&
      ['value', 'get', 'set', 'writable', 'enumerable', 'configurable'].every(
        (key) => Object.hasOwn(left, key) === Object.hasOwn(right, key) && Object.is(left[key], right[key]),
      );

function inheritedPetDescriptor(pet, name) {
  for (let prototype = Object.getPrototypeOf(pet); prototype; prototype = Object.getPrototypeOf(prototype)) {
    const descriptor = Object.getOwnPropertyDescriptor(prototype, name);
    if (descriptor) return descriptor;
  }
}

function handoffPetMethods(pet, installed) {
  const methods = installed ?? {
    entries: nativeWorldActorPetMethods.flatMap((name) => {
      const descriptor = inheritedPetDescriptor(pet, name);
      return typeof descriptor?.value === 'function'
        ? [{ name, method: descriptor.value, descriptor: Object.getOwnPropertyDescriptor(pet, name) }]
        : [];
    }),
    movementGetter: inheritedPetDescriptor(pet, '移动距离')?.get,
  };
  const ownMethods = new Map(installed ? installed.entries.map(({ name, wrapper }) => [name, wrapper]) : []);
  const methodsCurrent = () =>
    Object.isExtensible(pet) &&
    methods.entries.every((entry) => {
      const native = inheritedPetDescriptor(pet, entry.name),
        descriptor = Object.getOwnPropertyDescriptor(pet, entry.name);
      return (
        native?.value === entry.method &&
        (!entry.descriptor ||
          (Object.hasOwn(entry.descriptor, 'value') &&
            entry.descriptor.value === entry.method &&
            entry.descriptor.configurable)) &&
        (installed
          ? samePetDescriptor(entry.installed, descriptor)
          : samePetDescriptor(entry.descriptor, descriptor))
      );
    }) &&
    !Object.hasOwn(pet, '移动距离') &&
    inheritedPetDescriptor(pet, '移动距离')?.get === methods.movementGetter;

  return { methods, ownMethods, methodsCurrent };
}

function handoffRecordCheck({
  runtime,
  from,
  pet,
  state,
  base,
  installed,
  previous,
  descriptors,
  data,
  id,
  activePets,
  statuses,
  active,
  sourceRecords,
}) {
  return () =>
    !previous ||
    (Reflect.ownKeys(previous).length === Reflect.ownKeys(descriptors).length &&
      Reflect.ownKeys(descriptors).every((key) =>
        samePetDescriptor(descriptors[key], Object.getOwnPropertyDescriptor(previous, key)),
      ) &&
      previous.runtime === runtime &&
      previous.actor === from &&
      previous.pet === pet &&
      previous.base === base &&
      previous.state === state &&
      previous.data === data &&
      previous.id === id &&
      previous.activePets === activePets &&
      previous.statuses === statuses &&
      !previous.retired &&
      previous.frame === null &&
      previous.relocation === installed.relocation &&
      Object.getOwnPropertyDescriptor(previous.relocation, 'active')?.get === installed.relocationActive &&
      !previous.relocation?.active &&
      previous.pending === installed.pending &&
      petSetSize.call(installed.pending) === 0 &&
      previous.executing === installed.executing &&
      petSetSize.call(installed.executing) === 0 &&
      previous.allowed === installed.allowed &&
      petSetSize.call(installed.allowed) === 0 &&
      previous.animations === installed.animations &&
      [...Map.prototype.entries.call(installed.animations)].every(([table, value]) => {
        const actual = readPetAnimationTable(table, pet);
        return actual !== invalidAnimationTable && actual !== value;
      }) &&
      active.has(previous) &&
      sourceRecords?.has(previous));
}

function prepareHandoffRecipient({
  runtime,
  to,
  pet,
  recipientBase,
  state,
  methods,
  current,
  quiet,
  inventory,
  id,
  previous,
  active,
  sourceRecords,
  registry,
  actors,
}) {
  const fresh = createRecord(runtime, to, pet, recipientBase, state);
  fresh.relocation = createWorldEntityRelocation(runtime, pet, {
    kind: 'pet',
    current: () => fresh.current(),
    present: () =>
      fresh.current() &&
      validMembership(fresh) &&
      pet.是否已放置 &&
      pet.层数 === runtime.state.world.当前层数,
    busy: () => fresh.frame !== null,
    retire: () => fresh.retire(),
  });
  fresh.relocate = (x, y, check) => fresh.relocation.move(x, y, check);
  fresh.domains = createWorldActorPetDomains(runtime, to, pet, recipientBase, fresh);
  const replacements = prepareMethods(fresh, methods),
    recipientInventory = to.inventory,
    recipientRecords = new Set();
  let committed = false;
  return Object.freeze({
    domains: fresh.domains,
    current: () => !committed && current() && fresh.ownerCurrent(),
    commit() {
      if (
        committed ||
        !quiet() ||
        !fresh.ownerCurrent() ||
        inventory.get(id) === pet ||
        recipientInventory.get(id) !== pet ||
        getItemOwner(pet) !== to ||
        resolveItemDomain(pet, 'petManagement', () => null)?.ports !== fresh.domains.petManagement
      )
        throw new TypeError('Pet handoff lifetime changed');
      committed = true;
      if (previous) {
        previous.retired = true;
        previous.epoch++;
        Map.prototype.clear.call(previous.animations);
        Set.prototype.delete.call(active, previous);
        Set.prototype.delete.call(sourceRecords, previous);
      }
      for (const entry of replacements.entries) Object.defineProperty(pet, entry.name, entry.installed);
      fresh.removeCheck = registerPetExecutionCheck(pet, (selected) => {
        if (selected !== to) throw fresh.expired;
        fresh.check();
      });
      WeakMap.prototype.set.call(registry, pet, fresh);
      Set.prototype.add.call(active, fresh);
      if (!WeakMap.prototype.has.call(actors, to)) WeakMap.prototype.set.call(actors, to, recipientRecords);
      Set.prototype.add.call(WeakMap.prototype.get.call(actors, to), fresh);
    },
  });
}

/** Carried, quiet native pets can change execution generations without recall, status cleanup,
 * management callbacks, or collection. The caller moves the complete inventory bundle first.
 */
export function captureWorldActorPetHandoff(runtime, from, pet) {
  const state = states.get(runtime),
    previous = state?.records.get(pet),
    installed = previous && installedMethods.get(previous),
    base = itemDomainsFor(runtime, from),
    owner = getItemOwner(pet),
    inventory = from.inventory,
    activePets = from.activePets,
    statuses = from.petStatuses,
    data = pet.自定义数据,
    id = pet.唯一标识;
  if (!state || !base || !isSupportedWorldActorPet(runtime, pet)) return null;
  if (previous ? owner !== from || !installed : owner !== undefined) return null;
  const ownerCurrent = captureOwner(runtime, from, base),
    registry = state.records,
    actors = state.actors,
    active = state.active,
    sourceRecords = actors.get(from);
  const descriptors = previous && Object.getOwnPropertyDescriptors(previous);
  if (descriptors && Object.values(descriptors).some((descriptor) => !Object.hasOwn(descriptor, 'value')))
    return null;
  const { methods, ownMethods, methodsCurrent } = handoffPetMethods(pet, installed);
  const recordCurrent = handoffRecordCheck({
    runtime,
    from,
    pet,
    state,
    base,
    installed,
    previous,
    descriptors,
    data,
    id,
    activePets,
    statuses,
    active,
    sourceRecords,
  });
  const quiet = () =>
    states.get(runtime) === state &&
    !state.disposed &&
    state.records === registry &&
    state.actors === actors &&
    state.active === active &&
    registry.get(pet) === previous &&
    (!previous || actors.get(from) === sourceRecords) &&
    ownerCurrent() &&
    pet.自定义数据 === data &&
    pet.唯一标识 === id &&
    pet.是否已放置 === false &&
    !activePets.includes(pet) &&
    !statuses.has(pet) &&
    !isPetInventoryOperationBusy(pet) &&
    recordCurrent() &&
    methodsCurrent();
  const current = () =>
    quiet() &&
    getItemOwner(pet) === owner &&
    inventory.get(id) === pet &&
    (!previous ||
      resolveItemDomain(pet, 'petManagement', () => null)?.ports === previous.domains.petManagement);
  if (!current()) return null;
  return Object.freeze({
    current,
    methods: ownMethods,
    sourceDomains: previous?.domains,
    canReceive: (to, recipientBase) =>
      isWorldActor(runtime, to) &&
      itemDomainsFor(runtime, to) === recipientBase &&
      !to.activePets.includes(pet) &&
      !to.petStatuses.has(pet) &&
      !state.disposed,
    prepare(to, recipientBase) {
      if (!current() || !isWorldActor(runtime, to) || itemDomainsFor(runtime, to) !== recipientBase)
        return null;
      return prepareHandoffRecipient({
        runtime,
        to,
        pet,
        recipientBase,
        state,
        methods,
        current,
        quiet,
        inventory,
        id,
        previous,
        active,
        sourceRecords,
        registry,
        actors,
      });
    },
  });
}

export function cancelWorldActorPets(runtime, actor) {
  const state = states.get(runtime);
  for (const record of (actor ? state?.actors.get(actor) : state?.active) ?? []) record.retire();
}

/** Transport departure stops old work while keeping real pets, gear and status ownership. */
export function suspendWorldActorPets(runtime, actor) {
  const state = states.get(runtime);
  for (const record of (actor ? state?.actors.get(actor) : state?.active) ?? []) suspend(record);
}

/** Native equipped-pet skills run once per successful owner shot, including backpack uses. */
export function notifyWorldActorAttackingPets(runtime, actor, targets) {
  for (const pet of getActiveEquipment(actor)) {
    if (!isSupportedWorldActorPet(runtime, pet) || pet.自定义数据.get('休眠中')) continue;
    if (!getItemOwner(pet)) bindWorldActorPet(runtime, actor, pet, itemDomainsFor(runtime, actor));
    pet.当玩家攻击(targets ?? []);
  }
}

function suspend(record) {
  if (record.suspended) return;
  record.suspended = true;
  record.invalidateDeferred();
  record.closeInteraction();
}

/** Phase order matches the native local turn: AI, status after monsters, recovery at the end. */
export function advanceWorldActorPets(runtime, actor, phase) {
  const state = states.get(runtime);
  if (!state) return;
  for (const record of [...(state.actors.get(actor) ?? [])]) {
    if (shouldTickWorldSurvivalSource(runtime, record.pet) === false) continue;
    // A workbench pet is a held private bundle, not an abandoned/invalid deployed pet.
    // Its original life and status survive intervening world turns; it cannot run any phase.
    if (isPetInventoryOperationBusy(record.pet)) continue;
    if (!record.current() || !validMembership(record)) {
      record.retire();
      continue;
    }
    if (!isWorldActorPresent(runtime, actor) || !(actor.attributes.当前生命值 > 0)) {
      suspend(record);
      continue;
    }
    record.suspended = false;
    // The missed callback is private, not persisted. An old-floor deployed teleport pet also
    // reconstructs that need after cold restoration; re-entry never revives old skill timers.
    if (
      phase === 'ai' &&
      (record.pendingArrival ||
        (record.pet.是否已放置 &&
          record.pet.层数 !== runtime.state.world.当前层数 &&
          hasFloorTeleport(record)))
    ) {
      finishWorldActorPetArrival(record);
      if (!record.current() || !validMembership(record)) {
        record.retire();
        continue;
      }
      if (!isWorldActorPresent(runtime, actor) || !(actor.attributes.当前生命值 > 0)) {
        suspend(record);
        continue;
      }
    }
    const pet = record.pet,
      here = pet.是否已放置 && pet.层数 === runtime.state.world.当前层数;
    if (phase === 'ai' && here) pet.执行回合AI();
    if (phase === 'status' && here) actor.petStatuses.get(pet)?.更新状态();
    if (phase === 'recover' && (here || getActiveEquipment(actor).includes(pet))) pet.恢复生命值();
  }
}

function hasFloorTeleport(record) {
  const Type = record.runtime.types.瞬间移动饰品;
  return (
    typeof Type === 'function' &&
    Object.values(record.pet.自定义数据.get('装备') ?? {}).some((item) => item instanceof Type)
  );
}

function finishWorldActorPetArrival(record) {
  const { runtime, actor, pet } = record;
  record.pendingArrival = true;
  if (!isWorldActorPresent(runtime, actor) || !(actor.attributes.当前生命值 > 0)) {
    suspend(record);
    return false;
  }
  record.suspended = false;
  if (pet.是否已放置 && hasFloorTeleport(record)) pet.瞬移到玩家身旁();
  if (!isWorldActorPresent(runtime, actor) || !(actor.attributes.当前生命值 > 0)) {
    suspend(record);
    return false;
  }
  if (!record.current()) return false;
  if (pet.是否已放置 && pet.层数 === runtime.state.world.当前层数) {
    const status = record.statuses.get(pet),
      context = getStatusContext(status);
    if (context?.actor === actor && !context.authoritative && status.关联怪物 === pet) {
      const next = record.statusType().restoreLive(pet, status);
      retireActorStatusEffect(status);
      record.statuses.set(pet, next);
    }
  }
  record.pendingArrival = false;
  return true;
}

function moveWorldActorPetsToFloor(runtime) {
  for (const record of [...(states.get(runtime)?.active ?? [])]) {
    record.invalidateDeferred();
    record.closeInteraction();
    if (!record.current()) {
      record.retire();
      continue;
    }
    finishWorldActorPetArrival(record);
  }
}
