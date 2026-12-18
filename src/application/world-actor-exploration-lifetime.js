import { getItemOwner, releaseItemContext, resolveItemDomain } from '../features/items/ownership.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { markLocalIlluminationStale } from './lighting.js';
import { captureStatusContainer, isCurrentStatusContainer } from '../features/player/actor-status-effect.js';
import { ActorDirectory } from '../core/player-directory.js';
import { getLocalActor } from './actor-directory.js';
import { playerContextFields } from '../features/player/context.js';
import { rebuildActorAttributes } from '../features/player/actor-attributes.js';
import { CLEANSING_PRICE_SOURCE } from '../features/items/cleansing-permanent-buffs.js';
import { UPGRADE_HISTORY } from '../features/player/bonus-summary.js';
import { adoptWorldExplorationItem } from './world-actor-exploration.js';
import { isExplorationInventoryBusy } from './world-actor-exploration-inventory.js';
import { canRetireEquippedTradeTimer } from './world-trade-equipment.js';

const records = new WeakMap();
const methodRecords = new WeakMap();
const runtimes = new WeakMap();
const actorRecords = new WeakMap();
const attributeScopes = new WeakMap(),
  rebuildTickets = new WeakMap(),
  failedRebuilds = new WeakMap(),
  rebuilding = new WeakSet(),
  disposed = new WeakSet(),
  rebuildWatched = new WeakSet();
class ExpiredExplorationOperation extends Error {}
const nested = {
  使用: ['装备'],
  装备: ['尝试生成折跃门'],
  更新倒计时: ['触发爆炸', '安全销毁'],
  触发爆炸: ['安全销毁'],
  安全销毁: ['取消装备'],
};

export function getWorldExplorationRecord(runtime, item) {
  const record = records.get(item);
  return record?.runtime === runtime ? record : null;
}

export function hasBoundWorldTorch(runtime, actor) {
  for (const record of actorRecords.get(actor) ?? [])
    if (record.runtime === runtime && record.kind === '火把' && !record.retired) return true;
  return false;
}

export function removeExplorationTimer(record) {
  const { world, item } = record;
  for (const state of new Set([world, ...(world.所有地牢层?.values() ?? [])])) {
    if (state.所有计时器?.includes(item))
      state.所有计时器 = state.所有计时器.filter((timer) => timer !== item);
  }
}

function retireExploration(record, detach = false, nativeRenewal = false) {
  if (!record.retired) {
    record.retired = true;
    runtimes.get(record.runtime)?.delete(record);
    actorRecords.get(record.actor)?.delete(record);
    if (!nativeRenewal && records.get(record.item) === record && getItemOwner(record.item) === record.actor)
      removeExplorationTimer(record);
    if (!nativeRenewal) markLocalIlluminationStale(record.runtime);
  }
  if (!detach || records.get(record.item) !== record) return;
  for (const [name, descriptor, wrapper] of record.methods) {
    if (Object.getOwnPropertyDescriptor(record.item, name)?.value !== wrapper) continue;
    if (descriptor) Object.defineProperty(record.item, name, descriptor);
    else delete record.item[name];
  }
  releaseItemContext(record.item, record.actor);
  // Keep a managed inert record while native wrappers are being replaced. A failed renewal
  // must never expose the restored prototype methods to the legacy local adapter.
  if (!nativeRenewal) records.delete(record.item);
}

export function retireWorldExploration(record, detach = false) {
  retireExploration(record, detach);
}

function registry(runtime) {
  if (!runtimes.has(runtime)) {
    const entries = new Set();
    runtimes.set(runtime, entries);
    const off = runtime.players.onRemove((actor) => cancelWorldExploration(runtime, actor));
    const down = runtime.events?.on?.('actor:down', ({ id }) => {
      for (const record of entries) if (record.actor.id === id) removeExplorationTimer(record);
      markLocalIlluminationStale(runtime);
    });
    const floor = runtime.events?.on?.('team:arrived', () => {
      for (const record of [...entries])
        if (
          !record.frames.length &&
          record.inventory.get(record.id) === record.item &&
          isWorldActor(runtime, record.actor) &&
          getItemOwner(record.item) === record.actor
        )
          record.renew?.();
      markLocalIlluminationStale(runtime);
    });
    runtime.onDispose?.(() => {
      disposed.add(runtime);
      for (const record of [...entries]) retireWorldExploration(record);
      off();
      down?.();
      floor?.();
      runtimes.delete(runtime);
    });
  }
  return runtimes.get(runtime);
}

export function cancelWorldExploration(runtime, actor) {
  for (const record of [...(runtimes.get(runtime) ?? [])])
    if (!actor || actor === record.actor) retireWorldExploration(record);
}

export function sweepStaleExplorationItems(runtime, actor) {
  for (const record of [...(runtimes.get(runtime) ?? [])])
    if (record.actor === actor && !record.carried() && !record.frames.length) retireWorldExploration(record);
}

function createLifetimeRecord(runtime, actor, item, domains, kind) {
  const world = runtime.state.world,
    directory = runtime.players;
  const worldKeys = ['地牢', '当前层数', '房间地图', '房间列表', '怪物状态表'];
  const worldValues = worldKeys.map((key) => world[key]);
  const actorKeys = ['attributes', 'position', 'inventory', 'equipment', 'statuses', 'activePets'];
  const actorValues = actorKeys.map((key) => actor[key]);
  const statusContainer = captureStatusContainer(actorValues[actorKeys.indexOf('statuses')]);
  const record = {
    runtime,
    actor,
    item,
    domains,
    kind,
    world,
    id: item.唯一标识,
    data: item.自定义数据,
    inventory: actor.inventory,
    equipment: actor.equipment,
    frames: [],
    methods: [],
    retired: false,
    ports: null,
  };
  const current = (cleanup = false, attributes = actorValues[0]) =>
    !record.retired &&
    records.get(item) === record &&
    runtime.players === directory &&
    isWorldActor(runtime, actor) &&
    itemDomainsFor(runtime, actor) === domains &&
    runtime.state.world === world &&
    worldKeys.every((key, i) => world[key] === worldValues[i]) &&
    actorKeys.every((key, i) =>
      key === 'attributes'
        ? actor[key] === attributes
        : key === 'statuses'
          ? isCurrentStatusContainer(statusContainer, actorValues[i], actor[key])
          : actor[key] === actorValues[i],
    ) &&
    getItemOwner(item) === actor &&
    resolveItemDomain(item, 'exploration').ports === record.ports &&
    item.自定义数据 === record.data &&
    (item.唯一标识 === record.id || (cleanup && item.唯一标识 === null));
  record.current = (cleanup = false) => current(cleanup);
  attributeScopes.set(record, {
    previous: actorValues[0],
    current: (candidate) => current(false, candidate),
  });
  record.carried = () => record.current() && record.inventory.get(record.id) === item;
  record.check = () => {
    if (!record.frames.length || !record.current(record.finalizing === true))
      throw new ExpiredExplorationOperation();
  };
  record.call = (fn, receiver, args = []) => {
    record.check();
    const value = Reflect.apply(fn, receiver, args);
    record.check();
    return value;
  };
  methodRecords.set(record, []);
  return record;
}

export function createWorldExplorationLifetime(runtime, actor, item, domains, kind) {
  const record = createLifetimeRecord(runtime, actor, item, domains, kind);
  records.set(item, record);
  registry(runtime).add(record);
  if (!actorRecords.has(actor)) actorRecords.set(actor, new Set());
  actorRecords.get(actor).add(record);
  return record;
}

export function prepareWorldExplorationMethod(
  record,
  name,
  method,
  actorIndex = null,
  descriptor = undefined,
) {
  const { item, actor } = record;
  const wrapper = function (...args) {
    if (
      this !== item ||
      !record.current() ||
      (actorIndex !== null && args[actorIndex] != null && args[actorIndex] !== actor)
    )
      return false;
    const parent = record.frames.at(-1);
    if (parent && !nested[parent]?.includes(name)) return false;
    if (
      ['使用', '装备', '尝试生成折跃门', '更新倒计时'].includes(name) &&
      (!record.carried() || !(actor.attributes.当前生命值 > 0))
    )
      return false;
    if (actorIndex !== null) args[actorIndex] = actor;
    if (name === '安全销毁') record.finalizing = true;
    record.frames.push(name);
    try {
      return Reflect.apply(method, item, args);
    } catch (error) {
      if (!(error instanceof ExpiredExplorationOperation)) throw error;
      return false;
    } finally {
      record.frames.pop();
      if (!record.frames.length) {
        markLocalIlluminationStale(record.runtime);
        record.finalizing = false;
        if (item.唯一标识 === null) retireWorldExploration(record);
      }
    }
  };
  record.methods.push([name, descriptor, wrapper, method]);
  const prepared = Object.freeze({
    name,
    descriptor: descriptor && Object.freeze({ ...descriptor }),
    wrapper,
    method,
    installed: Object.freeze({
      configurable: true,
      writable: true,
      enumerable: Object.getOwnPropertyDescriptor(item, name)?.enumerable ?? false,
      value: wrapper,
    }),
  });
  methodRecords.get(record).push(prepared);
  return prepared;
}

export function wrapWorldExplorationMethod(record, name, method, actorIndex = null) {
  const prepared = prepareWorldExplorationMethod(
    record,
    name,
    method,
    actorIndex,
    Object.getOwnPropertyDescriptor(record.item, name),
  );
  Object.defineProperty(record.item, name, prepared.installed);
}

const sameHandoffDescriptor = (left, right) =>
  left === undefined
    ? right === undefined
    : right !== undefined &&
      ['value', 'get', 'set', 'writable', 'enumerable', 'configurable'].every(
        (key) => Object.hasOwn(left, key) === Object.hasOwn(right, key) && Object.is(left[key], right[key]),
      );

/** Pure admission for a carried exploration generation. No ordinary retirement path is used:
 * quiet transfer has no timers, light grants, portal interaction, or running native frame.
 */
export function captureWorldExplorationHandoff(runtime, from, item, kind, callbacks) {
  const previous = records.get(item),
    entries = runtimes.get(runtime),
    installed = previous && methodRecords.get(previous),
    base = itemDomainsFor(runtime, from),
    owner = getItemOwner(item),
    inventory = from.inventory,
    data = item.自定义数据,
    id = item.唯一标识,
    world = runtime.state.world,
    directory = runtime.players;
  if (
    !entries ||
    !base ||
    (previous ? previous.runtime !== runtime || owner !== from || !installed : owner !== undefined)
  )
    return null;
  const sourceRecords = actorRecords.get(from),
    scope = previous && attributeScopes.get(previous),
    actorKeys = ['attributes', 'position', 'inventory', 'equipment', 'statuses', 'activePets'],
    actorValues = actorKeys.map((key) => from[key]),
    worldKeys = ['地牢', '当前层数', '房间地图', '房间列表', '怪物状态表'],
    worldValues = worldKeys.map((key) => world[key]),
    descriptors = previous && Object.getOwnPropertyDescriptors(previous);
  if (descriptors && Object.values(descriptors).some((descriptor) => !Object.hasOwn(descriptor, 'value')))
    return null;
  const originals = callbacks.map(([name]) => {
    const saved = installed?.find((entry) => entry.name === name);
    return (
      saved ?? {
        name,
        method: nativeMethodAt(item, name),
        descriptor: Object.getOwnPropertyDescriptor(item, name),
      }
    );
  });
  const methodsCurrent = () =>
    Object.isExtensible(item) &&
    (!installed || installed.length === callbacks.length) &&
    originals.every((entry) => {
      const descriptor = Object.getOwnPropertyDescriptor(item, entry.name);
      return (
        typeof entry.method === 'function' &&
        nativeMethodAt(item, entry.name) === entry.method &&
        (!entry.descriptor ||
          (Object.hasOwn(entry.descriptor, 'value') &&
            entry.descriptor.value === entry.method &&
            entry.descriptor.configurable)) &&
        sameHandoffDescriptor(installed ? entry.installed : entry.descriptor, descriptor)
      );
    });
  const recordCurrent = () =>
    !previous ||
    (Reflect.ownKeys(previous).length === Reflect.ownKeys(descriptors).length &&
      Reflect.ownKeys(descriptors).every((key) =>
        sameHandoffDescriptor(descriptors[key], Object.getOwnPropertyDescriptor(previous, key)),
      ) &&
      previous.actor === from &&
      previous.item === item &&
      previous.domains === base &&
      previous.kind === kind &&
      previous.world === world &&
      previous.inventory === inventory &&
      previous.data === data &&
      previous.id === id &&
      !previous.retired &&
      !previous.frames.length &&
      !previous.finalizing &&
      entries.has(previous) &&
      sourceRecords?.has(previous));
  const noTimer = () =>
    [world, ...Map.prototype.values.call(world.所有地牢层)].every(
      (floor) => !floor.所有计时器?.includes(item) || canRetireEquippedTradeTimer(runtime, from, item, floor),
    );
  const quiet = () =>
    !disposed.has(runtime) &&
    !failedRebuilds.has(item) &&
    !rebuilding.has(from) &&
    !isExplorationInventoryBusy(item) &&
    runtimes.get(runtime) === entries &&
    records.get(item) === previous &&
    (!previous || actorRecords.get(from) === sourceRecords) &&
    runtime.players === directory &&
    isWorldActor(runtime, from) &&
    itemDomainsFor(runtime, from) === base &&
    runtime.state.world === world &&
    worldKeys.every((key, index) => world[key] === worldValues[index]) &&
    actorKeys.every((key, index) => from[key] === actorValues[index]) &&
    item.自定义数据 === data &&
    item.唯一标识 === id &&
    recordCurrent() &&
    methodsCurrent() &&
    noTimer();
  const current = () =>
    quiet() &&
    getItemOwner(item) === owner &&
    inventory.get(id) === item &&
    (!previous || scope?.current(actorValues[0]));
  if (!current()) return null;
  return Object.freeze({
    current,
    methods: new Map(installed ? installed.map(({ name, wrapper }) => [name, wrapper]) : []),
    sourceDomains: previous && Object.freeze({ inventory: base.inventory, exploration: previous.ports }),
    canReceive: (to, domains) =>
      isWorldActor(runtime, to) && itemDomainsFor(runtime, to) === domains && !rebuilding.has(to),
    prepare(to, domains) {
      if (
        !current() ||
        !isWorldActor(runtime, to) ||
        itemDomainsFor(runtime, to) !== domains ||
        rebuilding.has(to)
      )
        return null;
      const fresh = createLifetimeRecord(runtime, to, item, domains, kind),
        recipientRecords = new Set(),
        recipientKeys = actorKeys.map((key) => to[key]);
      const receiverCurrent = () =>
        runtime.players === directory &&
        isWorldActor(runtime, to) &&
        itemDomainsFor(runtime, to) === domains &&
        actorKeys.every((key, index) => to[key] === recipientKeys[index]) &&
        !rebuilding.has(to);
      let committed = false;
      return Object.freeze({
        record: fresh,
        originals: Object.freeze(originals),
        current: () => !committed && current() && receiverCurrent(),
        commit() {
          const replacements = methodRecords.get(fresh);
          if (
            committed ||
            !quiet() ||
            !receiverCurrent() ||
            inventory.get(id) === item ||
            fresh.inventory.get(id) !== item ||
            getItemOwner(item) !== to ||
            resolveItemDomain(item, 'exploration').ports !== fresh.ports ||
            replacements.length !== originals.length ||
            !replacements.every(
              (entry, index) =>
                entry.name === originals[index].name &&
                entry.method === originals[index].method &&
                sameHandoffDescriptor(entry.descriptor, originals[index].descriptor),
            )
          )
            throw new TypeError('Exploration handoff lifetime changed');
          committed = true;
          if (previous) {
            previous.retired = true;
            Set.prototype.delete.call(entries, previous);
            Set.prototype.delete.call(sourceRecords, previous);
          }
          for (const entry of replacements) Object.defineProperty(item, entry.name, entry.installed);
          WeakMap.prototype.set.call(records, item, fresh);
          Set.prototype.add.call(entries, fresh);
          if (!WeakMap.prototype.has.call(actorRecords, to))
            WeakMap.prototype.set.call(actorRecords, to, recipientRecords);
          Set.prototype.add.call(WeakMap.prototype.get.call(actorRecords, to), fresh);
        },
      });
    },
  });
}

export function resolveWorldExplorationContext(runtime, item, actor = null) {
  const record = getWorldExplorationRecord(runtime, item);
  if (!record) return null;
  if (actor != null && actor !== record.actor) throw new ExpiredExplorationOperation();
  record.check();
  return { actor: record.actor, ports: record.ports };
}

const ownValue = (object, key) => {
  const descriptor = object && Object.getOwnPropertyDescriptor(object, key);
  return descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
};
const mapEntries = Map.prototype.entries,
  mapSize = Object.getOwnPropertyDescriptor(Map.prototype, 'size').get,
  setValues = Set.prototype.values,
  setIterator = Set.prototype[Symbol.iterator],
  setSize = Object.getOwnPropertyDescriptor(Set.prototype, 'size').get;
const mapMethods = [
  'get',
  'set',
  'has',
  'entries',
  'values',
  'keys',
  'delete',
  'clear',
  'forEach',
  Symbol.iterator,
].map((key) => [key, ownValue(Map.prototype, key)]);
const setMethods = [
  'add',
  'has',
  'entries',
  'values',
  'keys',
  'delete',
  'clear',
  'forEach',
  Symbol.iterator,
].map((key) => [key, ownValue(Set.prototype, key)]);
const directoryMethods = ['has', 'require', 'list'].map((key) => [key, ActorDirectory.prototype[key]]);
const requireRebuild = (condition) => {
  if (!condition) throw new TypeError('Native exploration attributes-rebuild receipt changed');
};

function nativeMap(map) {
  return (
    map instanceof Map &&
    Object.getPrototypeOf(map) === Map.prototype &&
    Object.getOwnPropertyDescriptor(Map.prototype, 'size')?.get === mapSize &&
    Reflect.ownKeys(map).every((key) => mapMethods.some(([name]) => name === key)) &&
    mapMethods.every(([key, method]) => {
      const own = Object.getOwnPropertyDescriptor(map, key);
      return (
        ownValue(Map.prototype, key) === method &&
        (!own || (Object.hasOwn(own, 'value') && own.value === method))
      );
    })
  );
}

function mapPin(map) {
  requireRebuild(nativeMap(map));
  const entries = [...mapEntries.call(map)];
  return () =>
    nativeMap(map) &&
    mapSize.call(map) === entries.length &&
    [...mapEntries.call(map)].every(
      ([key, value], index) => Object.is(key, entries[index][0]) && Object.is(value, entries[index][1]),
    );
}

function listPin(list) {
  const dataList = () =>
    Array.isArray(list) &&
    Object.getPrototypeOf(list) === Array.prototype &&
    Reflect.ownKeys(list).every(
      (key) =>
        key === 'length' ||
        (typeof key === 'string' &&
          /^(0|[1-9]\d*)$/.test(key) &&
          Number(key) < list.length &&
          Object.hasOwn(Object.getOwnPropertyDescriptor(list, key) ?? {}, 'value')),
    );
  requireRebuild(dataList());
  const values = Array.from({ length: list.length }, (_, index) => ownValue(list, String(index)));
  return () =>
    dataList() &&
    list.length === values.length &&
    values.every((value, index) => Object.is(ownValue(list, String(index)), value));
}

function timerPin(world) {
  const floors = world.所有地牢层,
    sameFloors = mapPin(floors);
  const states = [world, ...[...mapEntries.call(floors)].map(([, floor]) => floor)];
  const pins = states.map((state) => {
    const descriptor = state && Object.getOwnPropertyDescriptor(state, '所有计时器');
    requireRebuild(!descriptor || Object.hasOwn(descriptor, 'value'));
    const timers = descriptor?.value,
      same = timers === undefined ? null : listPin(timers);
    return () => ownValue(state, '所有计时器') === timers && (!same || same());
  });
  requireRebuild(Array.isArray(world.所有计时器));
  return () => world.所有地牢层 === floors && sameFloors() && pins.every((same) => same());
}

/** Descriptor-only snapshots never invoke a permanent-buff getter before the native leaf does. */
function dataHash(value, seen = new Set()) {
  if (value === undefined) return 'undefined';
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number')
    return Number.isFinite(value) ? (Object.is(value, -0) ? '-0' : String(value)) : null;
  if (typeof value !== 'object' || seen.has(value)) return null;
  seen.add(value);
  try {
    if (value instanceof Set) {
      if (
        Object.getPrototypeOf(value) !== Set.prototype ||
        Reflect.ownKeys(value).length ||
        ownValue(Set.prototype, 'values') !== setValues ||
        ownValue(Set.prototype, Symbol.iterator) !== setIterator ||
        Object.getOwnPropertyDescriptor(Set.prototype, 'size')?.get !== setSize ||
        !setMethods.every(([key, method]) => ownValue(Set.prototype, key) === method)
      )
        return null;
      const entries = [...setValues.call(value)];
      return entries.every((entry) => typeof entry === 'string') ? JSON.stringify(['set', entries]) : null;
    }
    const array = Array.isArray(value),
      prototype = Object.getPrototypeOf(value);
    if (array ? prototype !== Array.prototype : ![Object.prototype, null].includes(prototype)) return null;
    const entries = [];
    for (const key of Reflect.ownKeys(value)) {
      if (array && key === 'length') continue;
      if (typeof key !== 'string' || ['__proto__', 'constructor', 'prototype'].includes(key)) return null;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!Object.hasOwn(descriptor ?? {}, 'value') || !descriptor.enumerable) return null;
      const hash = dataHash(descriptor.value, seen);
      if (hash === null) return null;
      entries.push([key, hash]);
    }
    return JSON.stringify([
      array ? 'array' : prototype === null ? 'null-object' : 'object',
      entries,
      ...(array ? [value.length] : []),
    ]);
  } finally {
    seen.delete(value);
  }
}

function expectedAttributesHash(initial, permanent) {
  if (dataHash(initial) === null || dataHash(permanent) === null) return null;
  const expected = { ...initial };
  for (const key of Object.keys(permanent)) {
    if (key === '已获得效果' || key === CLEANSING_PRICE_SOURCE || key === UPGRADE_HISTORY) continue;
    const value = ownValue(permanent, key);
    expected[key] =
      typeof expected[key] === 'number' && typeof value === 'number' ? (expected[key] || 0) + value : value;
  }
  const effects = ownValue(permanent, '已获得效果');
  if (!(effects instanceof Set)) return null;
  expected.已获得神龛效果 = [...setValues.call(effects)];
  return dataHash(expected);
}

function hostMember(runtime, actor) {
  const directory = runtime?.players;
  return (
    !disposed.has(runtime) &&
    !runtime?.state?.network?.联机模式 &&
    runtime?.session?.protocol?.enabled !== true &&
    directory instanceof ActorDirectory &&
    actor != null &&
    directoryMethods.every(([key, method]) => {
      const own = Object.getOwnPropertyDescriptor(directory, key);
      return (
        ActorDirectory.prototype[key] === method &&
        (!own || (Object.hasOwn(own, 'value') && own.value === method))
      );
    }) &&
    directory.has(actor.id) &&
    directory.require(actor.id) === actor &&
    (actor === getLocalActor(runtime) || isWorldActor(runtime, actor))
  );
}

function captureRebuildBoundary(runtime, actor, previous) {
  const state = runtime.state,
    world = state.world,
    directory = runtime.players,
    local = directory.local,
    rules = runtime.rules,
    types = runtime.types,
    runtimeData = runtime.data,
    network = state.network,
    domains = actor === local ? null : itemDomainsFor(runtime, actor),
    id = actor.id;
  const worldRoots = [
    '地牢',
    '地牢大小',
    '当前层数',
    '房间地图',
    '房间列表',
    '怪物状态表',
    '怪物动画状态',
    '所有地牢层',
    '所有怪物',
  ].map((key) => [key, world[key]]);
  const roots = playerContextFields
    .filter((key) => !['attributes', 'statuses'].includes(key))
    .map((key) => [key, actor[key]]);
  const roster = directory.list(),
    peers = roster
      .filter((body) => body !== actor)
      .map((body) => ({
        body,
        roots: playerContextFields.map((key) => [key, body[key]]),
      }));
  const statuses = actor.statuses,
    statusToken = captureStatusContainer(statuses),
    initial = actor.initialAttributes,
    permanent = actor.permanentBuffs,
    effects = ownValue(permanent, '已获得效果'),
    initialHash = dataHash(initial),
    permanentHash = dataHash(permanent),
    previousHash = dataHash(previous),
    expectedHash = expectedAttributesHash(initial, permanent),
    sameInventory = mapPin(actor.inventory),
    sameEquipment = mapPin(actor.equipment),
    sameTimers = timerPin(world),
    position = actor.position,
    x = ownValue(position, 'x'),
    y = ownValue(position, 'y');
  const current = (candidate, rebuilt = false) =>
    hostMember(runtime, actor) &&
    runtime.state === state &&
    state.world === world &&
    state.network === network &&
    runtime.players === directory &&
    directory.local === local &&
    actor.id === id &&
    runtime.rules === rules &&
    runtime.types === types &&
    runtime.data === runtimeData &&
    (domains === null || itemDomainsFor(runtime, actor) === domains) &&
    worldRoots.every(([key, value]) => world[key] === value) &&
    roots.every(([key, value]) => actor[key] === value) &&
    isCurrentStatusContainer(statusToken, statuses, actor.statuses) &&
    actor.attributes === candidate &&
    ownValue(position, 'x') === x &&
    ownValue(position, 'y') === y &&
    sameInventory() &&
    sameEquipment() &&
    sameTimers() &&
    (initialHash === null || dataHash(initial) === initialHash) &&
    (permanentHash === null || dataHash(permanent) === permanentHash) &&
    ownValue(permanent, '已获得效果') === effects &&
    (previousHash === null || dataHash(previous) === previousHash) &&
    directory.list().length === roster.length &&
    directory.list().every((body, index) => body === roster[index]) &&
    peers.every(({ body, roots: peerRoots }) =>
      peerRoots.every(([key, value]) => body[key] === value && body[key] !== candidate),
    ) &&
    (!rebuilt ||
      (candidate !== previous &&
        candidate !== initial &&
        candidate !== permanent &&
        expectedHash !== null &&
        dataHash(candidate) === expectedHash));
  return { current, sameTimers };
}

function nativeMethodAt(item, name) {
  for (let prototype = Object.getPrototypeOf(item); prototype; prototype = Object.getPrototypeOf(prototype)) {
    const descriptor = Object.getOwnPropertyDescriptor(prototype, name);
    if (descriptor) return Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
  }
}

function captureTorch(record, includeRetainedRing = false) {
  const { runtime, actor, item } = record,
    scope = attributeScopes.get(record);
  const supported = record.kind === '火把' || (includeRetainedRing && record.kind === '寻宝戒指');
  if (
    !supported ||
    record.retired ||
    record.frames.length ||
    isExplorationInventoryBusy(item) ||
    failedRebuilds.has(item) ||
    !scope?.current(scope.previous) ||
    record.inventory.get(record.id) !== item
  )
    return null;
  const Type = runtime.types[record.kind],
    prototype = Type?.prototype;
  const methodCount = record.kind === '火把' ? 8 : 5;
  if (
    Object.getPrototypeOf(item) !== prototype ||
    record.methods.length !== methodCount ||
    !nativeMap(record.data)
  )
    return null;
  const data = record.data,
    hash = dataHash([...mapEntries.call(data)]);
  if (hash === null) return null;
  const fields = [
    '唯一标识',
    '自定义数据',
    'x',
    'y',
    '已装备',
    '装备槽位',
    '是否被丢弃',
    '强化',
    '名称',
    '类型',
    '品质',
    '能否拾起',
    '是否正常物品',
    '阻碍怪物',
  ].map((key) => [key, Object.getOwnPropertyDescriptor(item, key)]);
  if (fields.some(([, descriptor]) => !Object.hasOwn(descriptor ?? {}, 'value'))) return null;
  const methods = record.methods.map(([name, descriptor, wrapper, method]) => ({
    name,
    descriptor,
    wrapper,
    method,
  }));
  const sourceCurrent = (fresh = null) =>
    runtime.types[record.kind] === Type &&
    Type.prototype === prototype &&
    Object.getPrototypeOf(item) === prototype &&
    nativeMap(data) &&
    dataHash([...mapEntries.call(data)]) === hash &&
    fields.every(
      ([key, descriptor]) =>
        Object.hasOwn(Object.getOwnPropertyDescriptor(item, key) ?? {}, 'value') &&
        ownValue(item, key) === descriptor.value,
    ) &&
    methods.every(
      ({ name, descriptor, wrapper, method }) =>
        typeof method === 'function' &&
        nativeMethodAt(item, name) === method &&
        (!descriptor || (Object.hasOwn(descriptor, 'value') && descriptor.value === method)) &&
        ownValue(item, name) === (fresh ? fresh.methods.find(([key]) => key === name)?.[2] : wrapper),
    ) &&
    record.inventory.get(record.id) === item &&
    actor.inventory === record.inventory &&
    actor.equipment === record.equipment;
  return sourceCurrent() ? { record, scope, sourceCurrent } : null;
}

export function isFailedWorldExplorationRebuild(runtime, item) {
  return failedRebuilds.get(item) === runtime;
}

export function isWorldExplorationRebuildBusy(runtime, actor) {
  return rebuilding.has(actor);
}

function failRebuild(record) {
  if (records.get(record.item) === record) failedRebuilds.set(record.item, record.runtime);
  // Do not detach or restore any source on failure. A retained managed tombstone prevents fallback.
  try {
    retireWorldExploration(record);
  } catch {
    record.retired = true;
  }
}

/** Only the synchronous native caller can mint these one-shot, source-specific tickets. */
export function consumeWorldExplorationRebuildTicket(runtime, actor, item, domains, ticket) {
  const claim = rebuildTickets.get(ticket);
  rebuildTickets.delete(ticket);
  requireRebuild(
    claim &&
      claim.batch.active &&
      claim.record.runtime === runtime &&
      claim.record.actor === actor &&
      claim.record.item === item &&
      claim.record.domains === domains &&
      claim.batch.boundary.current(claim.batch.candidate, true) &&
      !claim.record.frames.length &&
      !isExplorationInventoryBusy(item) &&
      claim.scope.current(claim.batch.candidate) &&
      claim.sourceCurrent(),
  );
  retireExploration(claim.record, true, true);
  return {
    previous: claim.record,
    commit(fresh) {
      requireRebuild(
        claim.batch.active &&
          claim.batch.boundary.current(claim.batch.candidate, true) &&
          records.get(item) === fresh &&
          fresh !== claim.record &&
          attributeScopes.get(fresh)?.current(claim.batch.candidate) &&
          fresh.carried() &&
          !fresh.frames.length &&
          claim.sourceCurrent(fresh) &&
          fresh.methods.length === claim.record.methods.length &&
          fresh.methods.every(
            ([name, , , method], index) =>
              name === claim.record.methods[index][0] && method === claim.record.methods[index][3],
          ),
      );
      claim.batch.renewed.add(fresh);
    },
    abort(fresh) {
      failRebuild(fresh ?? claim.record);
    },
  };
}

/** Host-only write path. Lighting reads/ticks never capture or renew execution roots. */
export function applyWorldActorPermanentBuffs(runtime, actor) {
  requireRebuild(hostMember(runtime, actor) && !rebuilding.has(actor));
  if (!rebuildWatched.has(runtime)) {
    rebuildWatched.add(runtime);
    runtime.onDispose?.(() => disposed.add(runtime));
  }
  const torches = [...(actorRecords.get(actor) ?? [])].filter(
    (record) => record.runtime === runtime && record.kind === '火把',
  );
  // No torch authority is being renewed: preserve the native leaf's ordinary local read sequence.
  if (!torches.length) {
    rebuildActorAttributes(actor);
    return;
  }
  const selected = torches.map((record) => captureTorch(record)).filter(Boolean);
  if (!selected.length) {
    rebuildActorAttributes(actor);
    return;
  }
  rebuildWithExplorationSources(runtime, actor, selected);
}

function rebuildWithExplorationSources(runtime, actor, selected) {
  const previous = selected[0].scope.previous,
    boundary = captureRebuildBoundary(runtime, actor, previous),
    batch = { active: true, boundary, candidate: null, renewed: new Set() },
    tickets = [];
  requireRebuild(boundary.current(previous));
  rebuilding.add(actor);
  try {
    // Exactly one call. Unknown setters/getters still run in the leaf's native order and escape unchanged.
    batch.candidate = rebuildActorAttributes(actor);
    requireRebuild(boundary.current(batch.candidate, true));
    for (const selectedRecord of selected) {
      const ticket = Object.freeze({});
      tickets.push(ticket);
      rebuildTickets.set(ticket, { ...selectedRecord, batch });
      requireRebuild(
        adoptWorldExplorationItem(
          runtime,
          actor,
          selectedRecord.record.item,
          selectedRecord.record.domains,
          ticket,
        ) === true,
      );
    }
    requireRebuild(boundary.current(batch.candidate, true));
    markLocalIlluminationStale(runtime);
  } catch (error) {
    for (const record of batch.renewed) failRebuild(record);
    for (const { record, scope } of selected) {
      const current = records.get(record.item),
        affected = current?.runtime === runtime && current.actor === actor ? current : record;
      try {
        if (!scope.current(scope.previous)) failRebuild(affected);
      } catch {
        failRebuild(affected);
      }
    }
    markLocalIlluminationStale(runtime);
    throw error;
  } finally {
    batch.active = false;
    for (const ticket of tickets) rebuildTickets.delete(ticket);
    rebuilding.delete(actor);
  }
}

/** A live, source-specific same-body renewal, never hydration or a sweep of arbitrary old items. */
export function captureWorldActorRespawnExploration(runtime, actor) {
  if (!hostMember(runtime, actor) || rebuilding.has(actor)) return null;
  const previous = actor.attributes,
    domains = itemDomainsFor(runtime, actor);
  const items = new Set([...actor.inventory.values(), ...actor.equipment.values()]);
  const selected = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const kind = ['火把', '寻宝戒指'].find(
      (name) =>
        typeof runtime.types[name] === 'function' &&
        Object.getPrototypeOf(item) === runtime.types[name].prototype,
    );
    if (!kind) continue;
    const record = records.get(item);
    if (!record || record.runtime !== runtime || record.actor !== actor || record.domains !== domains)
      return null;
    const source = captureTorch(record, true);
    if (!source) return null;
    selected.push(source);
  }
  let consumed = false;
  const current = () =>
    !consumed &&
    !rebuilding.has(actor) &&
    hostMember(runtime, actor) &&
    actor.attributes === previous &&
    itemDomainsFor(runtime, actor) === domains &&
    selected.every(({ scope, sourceCurrent }) => scope.current(previous) && sourceCurrent());
  if (!current()) return null;
  return Object.freeze({
    current,
    rebuild() {
      if (!current()) throw new TypeError('Respawn exploration source changed');
      consumed = true;
      if (selected.length) rebuildWithExplorationSources(runtime, actor, selected);
      else rebuildActorAttributes(actor);
      // Rebuild tickets deliberately keep timers pinned. Resume only these proven retained sources.
      for (const { record } of selected) {
        const fresh = records.get(record.item);
        if (!fresh?.carried() || fresh.actor !== actor || fresh.runtime !== runtime || fresh.frames.length)
          throw new TypeError('Respawn exploration renewal failed');
        if (
          fresh.kind === '火把' &&
          fresh.item.已装备 &&
          actor.attributes.当前生命值 > 0 &&
          !runtime.state.world.所有计时器.includes(fresh.item)
        )
          runtime.state.world.所有计时器.push(fresh.item);
      }
      return actor.attributes;
    },
  });
}

/** A new run discards proven sources instead of renewing them. The whole private
 * registry is admitted first; clearing inventory cannot hide an unknown record. */
export function captureWorldActorRestartExploration(runtime, actor) {
  if (!hostMember(runtime, actor) || rebuilding.has(actor)) return null;
  const entries = runtimes.get(runtime),
    owned = actorRecords.get(actor),
    domains = itemDomainsFor(runtime, actor),
    attributes = actor.attributes,
    inventory = actor.inventory,
    equipment = actor.equipment,
    world = runtime.state.world,
    floors = world.所有地牢层;
  if (!nativeMap(inventory) || !nativeMap(equipment) || !nativeMap(floors)) return null;
  const selected = [];
  for (const record of owned ?? []) {
    if (
      record.runtime !== runtime ||
      record.actor !== actor ||
      record.domains !== domains ||
      records.get(record.item) !== record ||
      !entries?.has(record)
    )
      return null;
    const source = captureTorch(record, true);
    if (!source) return null;
    selected.push(source);
  }
  if (
    [...(entries ?? [])].some(
      (record) => record.actor === actor && !selected.some((source) => source.record === record),
    )
  )
    return null;
  for (const item of new Set(
    [...mapEntries.call(inventory), ...mapEntries.call(equipment)].map(([, item]) => item),
  )) {
    if (!item || typeof item !== 'object') continue;
    const record = records.get(item),
      kind = ['火把', '寻宝戒指'].find(
        (name) => Object.getPrototypeOf(item) === runtime.types[name]?.prototype,
      );
    if ((record || kind) && !selected.some((source) => source.record.item === item)) return null;
  }
  const safeTimerStates = () => {
    if (runtime.state.world !== world || world.所有地牢层 !== floors || !nativeMap(floors)) return false;
    for (const state of [world, ...[...mapEntries.call(floors)].map(([, floor]) => floor)]) {
      const descriptor = state && Object.getOwnPropertyDescriptor(state, '所有计时器');
      if (descriptor && !Object.hasOwn(descriptor, 'value')) return false;
      if (descriptor?.value !== undefined) {
        try {
          if (!listPin(descriptor.value)()) return false;
        } catch {
          return false;
        }
      }
    }
    return Array.isArray(world.所有计时器);
  };
  let consumed = false;
  const current = () =>
    !consumed &&
    hostMember(runtime, actor) &&
    !rebuilding.has(actor) &&
    actor.attributes === attributes &&
    actor.inventory === inventory &&
    actor.equipment === equipment &&
    itemDomainsFor(runtime, actor) === domains &&
    runtimes.get(runtime) === entries &&
    actorRecords.get(actor) === owned &&
    (owned?.size ?? 0) === selected.length &&
    safeTimerStates() &&
    selected.every(
      ({ record, scope, sourceCurrent }) =>
        entries.has(record) &&
        records.get(record.item) === record &&
        scope.current(attributes) &&
        sourceCurrent(),
    );
  if (!current()) return null;
  return Object.freeze({
    current,
    retire() {
      if (!current()) throw new TypeError('Restart exploration source changed');
      consumed = true;
      // No detach, original prototype method, new light grant or owner release.
      // The discarded objects retain their managed inert wrappers indefinitely.
      for (const { record } of selected) retireWorldExploration(record);
    },
  });
}
