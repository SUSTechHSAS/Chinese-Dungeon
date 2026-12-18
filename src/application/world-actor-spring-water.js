import { ActorDirectory } from '../core/player-directory.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { getItemOwner } from '../features/items/ownership.js';
import { useSpringWater } from '../features/items/spring-water.js';
import { applyWorldActorPermanentBuffs } from './world-actor-exploration-lifetime.js';
import { captureStatusContainer, isCurrentStatusContainer } from '../features/player/actor-status-effect.js';
import { markLocalIlluminationStale } from './lighting.js';
import { isWorldSwitchBusy } from './world-actor-switches.js';
import { isWorldTimerBusy } from './world-timer-context.js';
import { isWorldObstacleBusy, hasActorObstaclePlacement } from './world-actor-obstacles.js';
import { isWorldBombBusy } from './world-actor-bombs.js';
import { isWorldConsumableBusy } from './world-actor-consumables.js';
import { isWorldSeedBusy } from './world-actor-seeds.js';
import { isWorldCleansingBusy, hasWorldActorCleansing } from './world-actor-cleansing-stone.js';
import { isWorldShrineBusy, hasWorldActorShrine } from './world-actor-shrine.js';
import { isWorldAltarBusy, hasWorldActorAltar } from './world-actor-altars.js';
import { isWorldActorWeaponBusy } from './world-actor-weapons.js';
import { hasWorldActorShop, isWorldActorShopBusy } from './world-actor-shop.js';
import { hasWorldActorFusion, isWorldActorFusionBusy } from './world-actor-fusion.js';
import { hasWorldActorRepair, isWorldActorRepairBusy } from './world-actor-repair.js';
import { hasWorldActorWish, isWorldActorWishBusy } from './world-actor-wishing-well.js';
import { hasWorldUpgrade, isWorldUpgradeBusy } from './world-actor-upgrade.js';
import { getWorldActorPetInteraction } from './world-actor-pet-interactions.js';
import { getWorldActorScrollInteraction } from './world-actor-scroll-interactions.js';
import { getWorldActorWarpGateInteraction } from './world-actor-warp-gate.js';

const records = new WeakMap(),
  busy = new WeakSet(),
  lives = new WeakMap(),
  activeUses = new WeakMap(),
  unsettled = new WeakMap(),
  nativeTypes = new WeakMap();
const description = '泉水已经干涸了。';
const methods = ['使用', '尝试互动'];
const field = (object, key) => {
  const descriptor = object && Object.getOwnPropertyDescriptor(object, key);
  return descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
};
const mapGet = Map.prototype.get,
  mapSet = Map.prototype.set,
  mapClear = Map.prototype.clear,
  mapEntries = Map.prototype.entries,
  mapValues = Map.prototype.values,
  mapSize = Object.getOwnPropertyDescriptor(Map.prototype, 'size').get,
  setValues = Set.prototype.values,
  setSize = Object.getOwnPropertyDescriptor(Set.prototype, 'size').get,
  weakMapHas = WeakMap.prototype.has;
const mapMethods = [
  'get',
  'set',
  'has',
  'entries',
  'values',
  'delete',
  'clear',
  'keys',
  'forEach',
  Symbol.iterator,
].map((name) => [name, field(Map.prototype, name)]);
const setMethods = [
  'add',
  'has',
  'entries',
  'values',
  'delete',
  'clear',
  'keys',
  'forEach',
  Symbol.iterator,
].map((name) => [name, field(Set.prototype, name)]);
const weakMapMethods = ['get', 'set', 'has', 'delete'].map((name) => [name, field(WeakMap.prototype, name)]);
class SpringWaterRefusal extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
const requireValue = (value, code = 'SPRING_WATER_STALE') => {
  if (!value) throw new SpringWaterRefusal(code);
};
function life(runtime) {
  if (!lives.has(runtime)) {
    const state = { active: true };
    lives.set(runtime, state);
    activeUses.set(runtime, new Set());
    const down = runtime.events?.on?.('actor:down', ({ id } = {}) => {
      for (const record of activeUses.get(runtime) ?? [])
        if (record.actorId === id) record.abandonOnDown = true;
    });
    runtime.onDispose?.(() => {
      state.active = false;
      down?.();
      activeUses.delete(runtime);
      unsettled.delete(runtime);
    });
  }
  return lives.get(runtime);
}
function nativeMap(value) {
  if (
    !(value instanceof Map) ||
    Object.getPrototypeOf(value) !== Map.prototype ||
    Object.getOwnPropertyDescriptor(Map.prototype, 'size')?.get !== mapSize ||
    Reflect.ownKeys(value).some((key) => !mapMethods.some(([name]) => name === key))
  )
    return false;
  return mapMethods.every(([name, method]) => {
    const own = Object.getOwnPropertyDescriptor(value, name);
    return (
      field(Map.prototype, name) === method && (!own || (Object.hasOwn(own, 'value') && own.value === method))
    );
  });
}
function nativeSet(value) {
  return (
    value instanceof Set &&
    Object.getPrototypeOf(value) === Set.prototype &&
    Reflect.ownKeys(value).length === 0 &&
    Object.getOwnPropertyDescriptor(Set.prototype, 'size')?.get === setSize &&
    setMethods.every(([name, method]) => field(Set.prototype, name) === method)
  );
}
function nativeWeakMap(value) {
  if (
    !(value instanceof WeakMap) ||
    Object.getPrototypeOf(value) !== WeakMap.prototype ||
    Reflect.ownKeys(value).some((key) => !weakMapMethods.some(([name]) => name === key)) ||
    !weakMapMethods.every(([name, method]) => {
      const own = Object.getOwnPropertyDescriptor(value, name);
      return (
        field(WeakMap.prototype, name) === method &&
        (!own || (Object.hasOwn(own, 'value') && own.value === method))
      );
    })
  )
    return false;
  try {
    return typeof weakMapHas.call(value, value) === 'boolean';
  } catch {
    return false;
  }
}
function nativeMethod(source, prototype, name) {
  const method = field(prototype, name),
    own = Object.getOwnPropertyDescriptor(source, name);
  return typeof method === 'function' && (!own || (Object.hasOwn(own, 'value') && own.value === method));
}
/** Called once by the native initializer, never by a use request or a source restore. */
export function registerWorldSpringWaterType(runtime, Type) {
  const previous = nativeTypes.get(runtime);
  if (previous) return previous.Type === Type;
  const prototype = field(Type, 'prototype'),
    sourceMethods = methods.map((name) => field(prototype, name));
  if (
    typeof Type !== 'function' ||
    !prototype ||
    !sourceMethods.every((method) => typeof method === 'function')
  )
    return false;
  nativeTypes.set(runtime, { Type, prototype, sourceMethods, base: runtime.types?.物品 });
  life(runtime); // Register disposal before even the first source/use can occur.
  return true;
}
export function isNativeSpringWater(runtime, source) {
  const native = nativeTypes.get(runtime);
  if (
    !native ||
    !source ||
    runtime.types?.泉水 !== native.Type ||
    runtime.types?.物品 !== native.base ||
    field(native.Type, 'prototype') !== native.prototype ||
    Object.getPrototypeOf(source) !== native.prototype ||
    !methods.every(
      (name, index) =>
        field(native.prototype, name) === native.sourceMethods[index] &&
        nativeMethod(source, native.prototype, name),
    ) ||
    !nativeMap(field(source, '自定义数据'))
  )
    return false;
  return (
    field(source, '类型') === '地形' &&
    field(source, '能否拾起') === false &&
    field(source, '是否正常物品') === false &&
    field(source, '阻碍怪物') === false &&
    [false, true].includes(mapGet.call(field(source, '自定义数据'), '已使用'))
  );
}
export function isWorldSpringWaterBusy(runtime) {
  return busy.has(runtime);
}

/** A failed irreversible attempt is neither an unused fountain nor a replayable saved action. */
export function hasUnsettledWorldSpringWater(runtime) {
  const entries = unsettled.get(runtime);
  if (!entries?.size) return false;
  const world = runtime.state.world,
    directory = runtime.players;
  // An unsupported replacement cannot prove that every previously attempted source is gone.
  if (!nativeMap(world?.所有地牢层)) return true;
  return [...entries].some((record) => {
    const body =
      directory instanceof ActorDirectory &&
      directory.has(record.actorId) &&
      directory.require(record.actorId) === record.actor;
    if (body) return true;
    const floors = [
      world?.地牢,
      ...[...mapValues.call(world.所有地牢层)].map((floor) => field(floor, '地牢数组')),
    ];
    // Attribute replacement or moving this source to another saved cell is not a receipt.
    return floors.some(
      (dungeon) =>
        Array.isArray(dungeon) &&
        dungeon.some(
          (row) => Array.isArray(row) && row.some((cell) => field(cell, '关联物品') === record.source),
        ),
    );
  });
}

/** Finish the lifetime of a partial use when its owner is downed.  A consumed source remains
 * spent; an unconsumed source can be tried again after the respawn reset restores the actor.
 */
export function retireWorldActorSpringWaterRecovery(runtime, actor) {
  const entries = unsettled.get(runtime);
  if (!actor) return false;
  let changed = false;
  for (const record of activeUses.get(runtime) ?? []) {
    if (record.actor !== actor) continue;
    record.abandonOnDown = true;
    changed = true;
  }
  for (const record of [...(entries ?? [])]) {
    if (record.actor !== actor) continue;
    changed = true;
    if ((activeUses.get(runtime) ?? new Set()).has(record)) record.abandonOnDown = true;
    else {
      record.abandonOnDown = true;
      finishDownedSpringWater(record);
    }
  }
  return changed;
}

function finishDownedSpringWater(record) {
  const { runtime, actor, source, data } = record,
    entries = unsettled.get(runtime);
  entries?.delete(record);
  if (records.get(source) === record) {
    if (record.stage >= 4 && isNativeSpringWater(runtime, source) && source.自定义数据 === data) {
      mapSet.call(data, '已使用', true);
      source.效果描述 = description;
      if (record.abandonOnDown) actor.attributes.当前生命值 = 0;
      record.settled = true;
      records.set(source, Object.freeze({ runtime, settled: true, attempted: true }));
    } else if (isNativeSpringWater(runtime, source) && source.自定义数据 === data) {
      // The fountain has no payment. Roll its partial writes back, preserve the actual death,
      // and leave the source usable after the ordinary team respawn resets the actor.
      actor.attributes = record.originalAttributes;
      const descriptors = record.attributeDescriptors;
      for (const key of Reflect.ownKeys(actor.attributes))
        if (!Object.hasOwn(descriptors, key)) Reflect.deleteProperty(actor.attributes, key);
      Object.defineProperties(actor.attributes, descriptors);
      actor.permanentBuffs = record.originalPermanent;
      mapClear.call(data);
      for (const [key, value] of record.originalValues) mapSet.call(data, key, value);
      source.效果描述 = record.oldDescription;
      if (record.abandonOnDown) actor.attributes.当前生命值 = 0;
      record.settled = false;
      records.delete(source);
    } else records.delete(source);
  }
  if (!entries?.size) unsettled.delete(runtime);
}

function fingerprint(value, seen = new Set()) {
  if (value === undefined) return 'undefined';
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number')
    return Number.isFinite(value) ? (Object.is(value, -0) ? '-0' : String(value)) : null;
  if (typeof value !== 'object' || seen.has(value)) return null;
  seen.add(value);
  try {
    if (value instanceof Set) {
      if (!nativeSet(value) || setSize.call(value) > 4096) return null;
      const values = [...setValues.call(value)];
      return values.every((entry) => typeof entry === 'string') ? JSON.stringify(['set', values]) : null;
    }
    const array = Array.isArray(value),
      prototype = Object.getPrototypeOf(value);
    if (array ? prototype !== Array.prototype : ![Object.prototype, null].includes(prototype)) return null;
    const keys = Reflect.ownKeys(value);
    if (keys.length > 4096) return null;
    const entries = [];
    for (const key of keys) {
      if (array && key === 'length') continue;
      if (typeof key !== 'string' || ['__proto__', 'constructor', 'prototype'].includes(key)) return null;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !Object.hasOwn(descriptor, 'value') || !descriptor.enumerable) return null;
      const encoded = fingerprint(descriptor.value, seen);
      if (encoded === null) return null;
      entries.push([key, encoded]);
    }
    return JSON.stringify([
      array ? 'array' : prototype === null ? 'null-object' : 'object',
      entries,
      ...(array ? [field(value, 'length')] : []),
    ]);
  } finally {
    seen.delete(value);
  }
}
function otherAction(runtime, actor, activeRecord = null) {
  return (
    [...(unsettled.get(runtime) ?? [])].some((record) => record !== activeRecord && record.actor === actor) ||
    isWorldSwitchBusy(runtime) ||
    isWorldTimerBusy(runtime) ||
    isWorldObstacleBusy(runtime) ||
    isWorldBombBusy(runtime) ||
    isWorldConsumableBusy(runtime) ||
    isWorldSeedBusy(runtime) ||
    isWorldCleansingBusy(runtime) ||
    isWorldShrineBusy(runtime) ||
    isWorldAltarBusy(runtime) ||
    hasActorObstaclePlacement(runtime, actor) ||
    hasWorldActorCleansing(runtime, actor) ||
    hasWorldActorShrine(runtime, actor) ||
    hasWorldActorAltar(runtime, actor) ||
    hasWorldActorShop(runtime, actor) ||
    hasWorldActorFusion(runtime, actor) ||
    hasWorldActorRepair(runtime, actor) ||
    hasWorldActorWish(runtime, actor) ||
    hasWorldUpgrade(runtime, actor) ||
    isWorldActorShopBusy(runtime, actor) ||
    isWorldActorFusionBusy(runtime, actor) ||
    isWorldActorRepairBusy(runtime, actor) ||
    isWorldActorWishBusy(runtime, actor) ||
    isWorldUpgradeBusy(runtime, actor) ||
    getWorldActorPetInteraction(runtime, actor) ||
    getWorldActorScrollInteraction(runtime, actor) ||
    getWorldActorWarpGateInteraction(runtime, actor) ||
    actor.itemTargetHandler ||
    actor.isGrappling ||
    actor.isTeleporting ||
    actor.isPlacingObstacle ||
    actor.playerAnimation?.正在动画 ||
    actor.activeScrolls.size > 0 ||
    [...actor.inventory.values()].some(isWorldActorWeaponBusy)
  );
}
function member(runtime, actor) {
  return (
    runtime.players instanceof ActorDirectory &&
    actor != null &&
    (actor === getLocalActor(runtime) || isWorldActor(runtime, actor)) &&
    runtime.players.has(actor.id) &&
    runtime.players.require(actor.id) === actor
  );
}
function sameMapEntries(map, expected) {
  if (!nativeMap(map) || mapSize.call(map) !== expected.length) return false;
  return [...mapEntries.call(map)].every(
    ([key, value], index) => Object.is(key, expected[index][0]) && Object.is(value, expected[index][1]),
  );
}
function sameSetEntries(set, expected) {
  return (
    nativeSet(set) &&
    setSize.call(set) === expected.length &&
    [...setValues.call(set)].every((value, index) => Object.is(value, expected[index]))
  );
}
function sameListEntries(list, expected) {
  return (
    Array.isArray(list) &&
    Object.getPrototypeOf(list) === Array.prototype &&
    field(list, 'length') === expected.length &&
    expected.every((value, index) => field(list, String(index)) === value)
  );
}
function resourceHash(attributes, key, value) {
  const descriptors = Object.getOwnPropertyDescriptors(attributes);
  descriptors[key] = { value, enumerable: true, writable: true, configurable: true };
  return fingerprint(Object.create(Object.getPrototypeOf(attributes), descriptors));
}
function capture(runtime, actor, source) {
  requireValue(
    life(runtime).active && !runtime.state.network?.联机模式 && member(runtime, actor),
    'INVALID_ACTOR',
  );
  requireValue(isNativeSpringWater(runtime, source), 'INVALID_SPRING_WATER');
  requireValue(mapGet.call(field(source, '自定义数据'), '已使用') === false, 'SPRING_WATER_SPENT');
  const weakPetStatuses =
    actor === getLocalActor(runtime) && nativeWeakMap(actor.petStatuses) ? actor.petStatuses : null;
  requireValue(
    nativeMap(actor.inventory) &&
      nativeMap(actor.equipment) &&
      (weakPetStatuses !== null || nativeMap(actor.petStatuses)) &&
      nativeSet(actor.activeScrolls) &&
      nativeSet(actor.visitedRooms) &&
      nativeSet(actor.revealedCells) &&
      Array.isArray(actor.statuses),
    'INVALID_ACTOR',
  );
  const state = runtime.state,
    world = state.world,
    game = state.game,
    directory = runtime.players,
    local = directory.local,
    types = runtime.types,
    Type = types.泉水,
    prototype = Type.prototype,
    rules = runtime.rules,
    runtimeData = runtime.data,
    network = state.network,
    owner = getItemOwner(source),
    data = field(source, '自定义数据'),
    x = field(source, 'x'),
    y = field(source, 'y'),
    id = field(source, '唯一标识'),
    dungeon = world.地牢,
    size = world.地牢大小,
    floor = world.当前层数;
  requireValue(typeof id === 'symbol' && (owner === undefined || owner === actor), 'INVALID_SPRING_WATER');
  requireValue(
    Number.isSafeInteger(size) &&
      size > 0 &&
      Number.isSafeInteger(floor) &&
      floor >= 0 &&
      Array.isArray(dungeon) &&
      dungeon.length === size &&
      Number.isSafeInteger(x) &&
      Number.isSafeInteger(y) &&
      x >= 0 &&
      y >= 0 &&
      x < size &&
      y < size,
    'INVALID_SPRING_WATER',
  );
  const row = dungeon[y],
    cell = row?.[x],
    position = actor.position,
    origin = { x: position.x, y: position.y },
    attributes = actor.attributes,
    initial = actor.initialAttributes,
    permanent = actor.permanentBuffs;
  requireValue(
    Array.isArray(row) &&
      row.length === size &&
      cell?.关联物品 === source &&
      Number.isSafeInteger(origin.x) &&
      Number.isSafeInteger(origin.y) &&
      origin.x >= 0 &&
      origin.y >= 0 &&
      origin.x < size &&
      origin.y < size &&
      Math.abs(origin.x - x) + Math.abs(origin.y - y) <= 1,
    'OUT_OF_REACH',
  );
  requireValue(nativeSet(field(permanent, '已获得效果')), 'INVALID_ACTOR');
  const maximumHealth = 100 + (field(attributes, '最大生命值加成') || 0),
    rebuiltMaximumHealth = 100 + (field(initial, '最大生命值加成') || 0);
  requireValue(
    Number.isFinite(field(attributes, '当前生命值')) &&
      field(attributes, '当前生命值') > 0 &&
      Number.isFinite(field(attributes, '当前能量值')) &&
      field(attributes, '允许移动') === 0 &&
      Number.isFinite(field(initial, '当前生命值')) &&
      field(initial, '当前生命值') > 0 &&
      Number.isFinite(field(initial, '当前能量值')) &&
      field(initial, '允许移动') === 0 &&
      Number.isFinite(maximumHealth) &&
      maximumHealth > 0 &&
      Number.isFinite(rebuiltMaximumHealth) &&
      rebuiltMaximumHealth > 0,
    'INVALID_ACTOR',
  );
  const settings = game.自定义全局设置,
    initialEnergy = field(settings, '初始能量值');
  requireValue(
    initialEnergy === undefined || (Number.isFinite(initialEnergy) && initialEnergy >= 0),
    'INVALID_CONFIGURATION',
  );
  const roots = [
    'inventory',
    'equipment',
    'petStatuses',
    'activePets',
    'activeScrolls',
    'summons',
    'playerAnimation',
    'visitedRooms',
    'revealedCells',
    'movementHistory',
    'spawnPosition',
    'distanceMap',
    'lastDeath',
  ].map((key) => [key, actor[key]]);
  const scalars = [
    'inventoryCapacity',
    'equipmentCapacity',
    'equipmentPage',
    'equipmentPageSize',
    'equipmentPageLimit',
    'profession',
    'totalTurns',
    'totalDamageTaken',
    'deathCount',
    'isGrappling',
    'isTeleporting',
    'isPlacingObstacle',
    'isResting',
    'itemTargetHandler',
    'trackingMonsterCount',
    'grappleTimer',
    'checkpoint',
  ].map((key) => [key, actor[key]]);
  const mapContents = ['inventory', 'equipment', ...(weakPetStatuses === null ? ['petStatuses'] : [])].map(
      (key) => [actor[key], [...mapEntries.call(actor[key])]],
    ),
    setContents = ['activeScrolls', 'visitedRooms', 'revealedCells'].map((key) => [
      actor[key],
      [...setValues.call(actor[key])],
    ]),
    listContents = ['statuses', 'activePets', 'summons', 'movementHistory', 'distanceMap'].map((key) => [
      actor[key],
      [...actor[key]],
    ]);
  const values = new Map(mapEntries.call(data)),
    dataHash = fingerprint([...values]),
    initialHash = fingerprint(initial),
    permanentHash = fingerprint(permanent),
    attributesHash = fingerprint(attributes),
    settingsHash = fingerprint(settings),
    positionHash = fingerprint(position),
    animationHash = fingerprint(actor.playerAnimation);
  requireValue(
    dataHash !== null &&
      initialHash !== null &&
      permanentHash !== null &&
      attributesHash !== null &&
      settingsHash !== null &&
      positionHash !== null &&
      animationHash !== null,
    'INVALID_CONFIGURATION',
  );
  const flags = [
    '类型',
    '能否拾起',
    '是否正常物品',
    '名称',
    '图标',
    '颜色索引',
    '品质',
    '强化',
    '是否隐藏',
    '阻碍怪物',
  ].map((key) => [key, field(source, key)]);
  requireValue(
    flags.every(([key]) => Object.hasOwn(Object.getOwnPropertyDescriptor(source, key) ?? {}, 'value')) &&
      Object.hasOwn(Object.getOwnPropertyDescriptor(source, '效果描述') ?? {}, 'value'),
    'INVALID_SPRING_WATER',
  );
  const pathfinding = rules.pathfinding,
    line = pathfinding?.快速直线检查,
    floors = world.所有地牢层,
    domains = actor === local ? null : itemDomainsFor(runtime, actor),
    worldRoots = ['房间地图', '怪物状态表', '怪物动画状态', '房间列表', '所有怪物'].map((key) => [
      key,
      world[key],
    ]),
    renderer = rules.renderer,
    render = renderer?.绘制,
    notifications = rules.notifications,
    notice = actor === local ? notifications?.显示通知 : null,
    events = runtime.events,
    emit = events?.emit;
  requireValue(nativeMap(floors), 'INVALID_WORLD');
  const stored = mapGet.call(floors, floor),
    storedDungeon = field(stored, '地牢数组'),
    floorContents = [...mapEntries.call(floors)];
  const record = {
    runtime,
    source,
    actor,
    actorId: actor.id,
    directory,
    world,
    dungeon,
    x,
    y,
    data,
    id,
    attributes,
    attributesHash,
    originalAttributes: attributes,
    attributeDescriptors: Object.getOwnPropertyDescriptors(attributes),
    originalPermanent: permanent,
    originalValues: new Map(values),
    oldDescription: field(source, '效果描述'),
    permanent,
    permanentHash,
    permanentEffects: field(permanent, '已获得效果'),
    values,
    dataHash,
    initial,
    initialEnergy,
    maximumHealth,
    rebuiltMaximumHealth,
    maximumEnergy: initialEnergy || 100,
    render,
    notice,
    events,
    emit,
    attempted: false,
    consumed: false,
    cleared: false,
    rebuilt: false,
    settled: false,
    failed: false,
    stage: 0,
  };
  const statuses = actor.statuses,
    statusToken = captureStatusContainer(statuses),
    statusItems = [...statuses],
    sourceMethods = methods.map((name) => field(prototype, name)),
    oldDescription = field(source, '效果描述');
  record.check = () => {
    requireValue(
      !record.failed && !otherAction(runtime, actor, record),
      record.failed ? 'SPRING_WATER_STALE' : 'BUSY',
    );
    requireValue(
      life(runtime).active &&
        !runtime.state.network?.联机模式 &&
        runtime.state === state &&
        runtime.state.world === world &&
        runtime.state.game === game &&
        runtime.players === directory &&
        runtime.rules === rules &&
        runtime.data === runtimeData &&
        state.network === network &&
        directory.local === local &&
        actor.id === record.actorId &&
        member(runtime, actor) &&
        (domains === null || itemDomainsFor(runtime, actor) === domains) &&
        runtime.types === types &&
        types.泉水 === Type &&
        Type.prototype === prototype &&
        methods.every(
          (name, index) =>
            field(prototype, name) === sourceMethods[index] && nativeMethod(source, prototype, name),
        ) &&
        isNativeSpringWater(runtime, source) &&
        field(source, '唯一标识') === id &&
        field(source, '自定义数据') === data &&
        field(source, 'x') === x &&
        field(source, 'y') === y &&
        getItemOwner(source) === owner &&
        world.地牢 === dungeon &&
        world.地牢大小 === size &&
        dungeon.length === size &&
        world.当前层数 === floor &&
        world.所有地牢层 === floors &&
        sameMapEntries(floors, floorContents) &&
        mapGet.call(floors, floor) === stored &&
        field(stored, '地牢数组') === storedDungeon &&
        worldRoots.every(([key, value]) => world[key] === value) &&
        dungeon[y] === row &&
        row.length === size &&
        row[x] === cell &&
        cell.关联物品 === source &&
        actor.position === position &&
        fingerprint(position) === positionHash &&
        position.x === origin.x &&
        position.y === origin.y &&
        game.自定义全局设置 === settings &&
        field(settings, '初始能量值') === initialEnergy &&
        fingerprint(settings) === settingsHash &&
        rules.pathfinding === pathfinding &&
        pathfinding?.快速直线检查 === line &&
        rules.renderer === renderer &&
        renderer?.绘制 === render &&
        rules.notifications === notifications &&
        (actor !== local || notifications?.显示通知 === notice) &&
        runtime.events === events &&
        events?.emit === emit &&
        roots.every(([key, value]) => actor[key] === value) &&
        scalars.every(([key, value]) => Object.is(actor[key], value)) &&
        fingerprint(actor.playerAnimation) === animationHash &&
        (weakPetStatuses === null ||
          (actor.petStatuses === weakPetStatuses && nativeWeakMap(weakPetStatuses))) &&
        mapContents.every(([map, expected]) => sameMapEntries(map, expected)) &&
        setContents.every(([set, expected]) => sameSetEntries(set, expected)) &&
        listContents.every(([list, expected]) => sameListEntries(list, expected)) &&
        actor.initialAttributes === initial &&
        fingerprint(initial) === initialHash &&
        actor.attributes === record.attributes &&
        fingerprint(record.attributes) === record.attributesHash &&
        actor.permanentBuffs === record.permanent &&
        field(record.permanent, '已获得效果') === record.permanentEffects &&
        fingerprint(record.permanent) === record.permanentHash &&
        actor.statuses === statuses &&
        isCurrentStatusContainer(statusToken, statuses, actor.statuses) &&
        sameListEntries(statuses, statusItems) &&
        flags.every(
          ([key, value]) =>
            Object.hasOwn(Object.getOwnPropertyDescriptor(source, key) ?? {}, 'value') &&
            Object.is(field(source, key), value),
        ) &&
        mapSize.call(data) === record.values.size &&
        [...record.values].every(
          ([key, value]) => data.has(key) && Object.is(mapGet.call(data, key), value),
        ) &&
        fingerprint([...mapEntries.call(data)]) === record.dataHash &&
        Object.hasOwn(Object.getOwnPropertyDescriptor(source, '效果描述') ?? {}, 'value') &&
        (field(source, '效果描述') === oldDescription ||
          (record.settled && field(source, '效果描述') === description)),
    );
    return true;
  };
  record.check();
  if (origin.x !== x || origin.y !== y) {
    requireValue(typeof line === 'function', 'OUT_OF_REACH');
    const reachable = Reflect.apply(line, undefined, [origin.x, origin.y, x, y, 1]);
    record.check();
    requireValue(reachable === true, 'OUT_OF_REACH');
  }
  return record;
}
function rememberAttempt(record) {
  if (record.attempted) return;
  record.attempted = true;
  let entries = unsettled.get(record.runtime);
  if (!entries) unsettled.set(record.runtime, (entries = new Set()));
  entries.add(record);
}
function portsFor(record) {
  const { runtime, actor, source } = record;
  const assertActor = (selected) => {
    requireValue(selected === actor);
    record.check();
  };
  return {
    assertActor,
    settings: {
      getInitialEnergy(selected) {
        assertActor(selected);
        return record.initialEnergy;
      },
    },
    effects: {
      check: record.check,
      commitResource(selected, key, value) {
        assertActor(selected);
        const expectedKey = ['当前生命值', '当前能量值', '当前生命值', '当前能量值'][record.stage],
          expectedValue = [
            record.maximumHealth,
            record.maximumEnergy,
            record.rebuiltMaximumHealth,
            record.maximumEnergy,
          ][record.stage];
        requireValue(
          key === expectedKey &&
            Number.isFinite(value) &&
            Object.is(value, expectedValue) &&
            (record.stage < 2 ? !record.consumed && !record.rebuilt : record.rebuilt && !record.settled),
          'RESOURCE_NOT_COMMITTED',
        );
        // Fix the complete receipt before a write: nested data must not be re-read and adopted afterwards.
        const expectedHash = resourceHash(record.attributes, key, value);
        requireValue(expectedHash !== null, 'RESOURCE_NOT_COMMITTED');
        rememberAttempt(record); // Before even a setter that writes and then throws.
        record.attributes[key] = value;
        requireValue(
          field(record.attributes, key) === value && fingerprint(record.attributes) === expectedHash,
          'RESOURCE_NOT_COMMITTED',
        );
        record.attributesHash = expectedHash;
        record.stage++;
        record.check();
        if (record.stage === 4) {
          record.settled = true;
          unsettled.get(runtime)?.delete(record);
        }
        return true;
      },
      consume(selected, item) {
        assertActor(selected);
        requireValue(item === source && record.stage === 2 && !record.consumed, 'SOURCE_NOT_CONSUMED');
        const expectedValues = new Map(record.values);
        expectedValues.set('已使用', true);
        const expectedHash = fingerprint([...mapEntries.call(expectedValues)]);
        mapSet.call(record.data, '已使用', true);
        requireValue(
          mapGet.call(record.data, '已使用') === true &&
            fingerprint([...mapEntries.call(record.data)]) === expectedHash,
          'SOURCE_NOT_CONSUMED',
        );
        record.values = expectedValues;
        record.dataHash = expectedHash;
        record.consumed = true;
        record.check();
        return true;
      },
      clearPermanentBuffs(selected) {
        assertActor(selected);
        requireValue(record.consumed && !record.cleared, 'PERMANENT_NOT_CLEARED');
        const effects = new Set(),
          cleared = { 已获得效果: effects },
          expectedHash = fingerprint(cleared);
        actor.permanentBuffs = cleared;
        requireValue(
          actor.permanentBuffs === cleared &&
            field(cleared, '已获得效果') === effects &&
            fingerprint(cleared) === expectedHash,
          'PERMANENT_NOT_CLEARED',
        );
        record.permanent = cleared;
        record.permanentHash = expectedHash;
        record.permanentEffects = effects;
        record.cleared = true;
        record.check();
        return true;
      },
      applyPermanentBuffs(selected) {
        assertActor(selected);
        requireValue(record.cleared && !record.rebuilt, 'ATTRIBUTES_NOT_REBUILT');
        const previous = record.attributes,
          expectedHash = fingerprint({ ...record.initial, 已获得神龛效果: [] });
        applyWorldActorPermanentBuffs(runtime, actor);
        const rebuilt = actor.attributes;
        requireValue(rebuilt !== previous && fingerprint(rebuilt) === expectedHash, 'ATTRIBUTES_NOT_REBUILT');
        record.attributes = rebuilt;
        record.attributesHash = expectedHash;
        record.rebuilt = true;
        record.check();
      },
      notify(selected, message, level) {
        assertActor(selected);
        if (typeof record.emit === 'function')
          Reflect.apply(record.emit, record.events, [
            'actor:notification',
            { id: record.actorId, message, level },
          ]);
        record.check();
        if (actor === getLocalActor(runtime) && typeof record.notice === 'function')
          record.notice.call(void 0, message, level);
        record.check();
      },
      render(selected) {
        assertActor(selected);
        if (typeof record.render === 'function') record.render.call(void 0);
        record.check();
      },
    },
  };
}

/** Immediate host execution only. A source tombstone cannot be rebound through an actor ID. */
export function useWorldActorSpringWater(runtime, actor, source) {
  if (busy.has(runtime)) return { used: false, code: 'BUSY' };
  const previous = records.get(source);
  if (previous)
    return {
      used: false,
      code:
        previous.runtime !== runtime
          ? 'INVALID_SPRING_WATER'
          : previous.settled
            ? 'SPRING_WATER_SPENT'
            : previous.attempted
              ? 'SPRING_WATER_UNSETTLED'
              : 'SPRING_WATER_STALE',
    };
  busy.add(runtime);
  let record;
  try {
    record = capture(runtime, actor, source);
    records.set(source, record);
    activeUses.get(runtime).add(record);
    const used = useSpringWater(actor, source, portsFor(record));
    record.check();
    requireValue(used === true && record.settled, 'SPRING_WATER_NOT_COMMITTED');
    return { used: true, sourceConsumed: true, attributesRebuilt: true };
  } catch (error) {
    if (record?.settled) {
      try {
        record.check();
        return { used: true, sourceConsumed: true, attributesRebuilt: true, presentationFailed: true };
      } catch {
        record.settled = false;
        unsettled.get(runtime)?.add(record);
      }
    }
    if (record) record.failed = true;
    return { used: false, code: error.code ?? 'SPRING_WATER_ERROR', partial: record?.attempted === true };
  } finally {
    activeUses.get(runtime)?.delete(record);
    if (record?.abandonOnDown) finishDownedSpringWater(record);
    if (record?.settled) records.set(source, { runtime, settled: true, attempted: true });
    else if (record && !record.attempted && records.get(source) === record) records.delete(source);
    busy.delete(runtime);
    if (record?.attempted) markLocalIlluminationStale(runtime);
  }
}
