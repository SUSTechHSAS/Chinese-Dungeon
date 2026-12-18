import { ActorDirectory } from '../core/player-directory.js';
import { isWorldActor } from './actor-rules.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { buildLocalFloorModel } from './floor-model.js';
import { captureWorldExitRetrySpace } from './world-exit-retry-space.js';
import { canStep } from '../core/floor-model.js';
import { getItemOwner } from '../features/items/ownership.js';
import { placeItemInCell, placeItemInRoom } from '../features/world/item-placement.js';
import { generateMazeExit } from '../features/world/maze-exit.js';
import { placeStairs } from '../features/world/stair-placement.js';
import { createWizardLibraryRooms } from '../features/world/wizard-library-layout.js';
import { readBossExitState } from '../features/world/boss-exit-state.js';

const authorities = new WeakMap(),
  captures = new WeakMap(),
  restoreTokens = new WeakMap();
const kinds = new Map([
  ['maze', { floor: 5, type: '米诺陶' }],
  ['archmage', { floor: 10, type: '大魔法师' }],
]);
const methods = ['受伤', '恢复背景类型', '触发受击动画', '绘制血条'];
const originalFinalRoom = Object.freeze(createWizardLibraryRooms().find((room) => room.名称 === '最终秘室'));
const refuse = () => false;
const failure = (code) => Object.assign(new TypeError('Native boss exit: ' + code), { code });
const requireValue = (condition, code = 'BOSS_EXIT_SOURCE_INVALID') => {
  if (!condition) throw failure(code);
};
const own = (object, key, required = true) => {
  const property = object && Object.getOwnPropertyDescriptor(object, key);
  requireValue(!property || Object.hasOwn(property, 'value'));
  requireValue(!required || property);
  return property?.value;
};
const point = (value, size) =>
  value &&
  Number.isSafeInteger(value.x) &&
  Number.isSafeInteger(value.y) &&
  value.x >= 0 &&
  value.y >= 0 &&
  value.x < size &&
  value.y < size;
const nativeArray = (value, maximum = 512 * 512) => {
  if (
    !Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Array.prototype ||
    value.length > maximum ||
    Reflect.ownKeys(value).length !== value.length + 1
  )
    return false;
  for (let i = 0; i < value.length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, i);
    if (!descriptor || !Object.hasOwn(descriptor, 'value')) return false;
  }
  return true;
};
const nativeMap = (value) =>
  value instanceof Map &&
  Object.getPrototypeOf(value) === Map.prototype &&
  Reflect.ownKeys(value).length === 0;
const inside = (position, room) =>
  position.x >= room.x &&
  position.x < room.x + room.w &&
  position.y >= room.y &&
  position.y < room.y + room.h;
const sameFinalRoom = (room) =>
  room && ['名称', 'id', 'x', 'y', 'w', 'h'].every((key) => own(room, key) === originalFinalRoom[key]);
function prototypeMethod(prototype, key) {
  for (let current = prototype; current; current = Object.getPrototypeOf(current)) {
    const descriptor = Object.getOwnPropertyDescriptor(current, key);
    if (descriptor) {
      requireValue(Object.hasOwn(descriptor, 'value') && typeof descriptor.value === 'function');
      return descriptor.value;
    }
  }
  throw failure('BOSS_EXIT_SOURCE_INVALID');
}
function sourceMethod(source, prototype, key) {
  const descriptor = Object.getOwnPropertyDescriptor(source, key);
  if (descriptor) {
    requireValue(Object.hasOwn(descriptor, 'value'));
    return descriptor.value;
  }
  return prototypeMethod(prototype, key);
}

function native(runtime, host = runtime?.nativeHost) {
  return Boolean(
    runtime &&
      !runtime.disposed &&
      host &&
      !host.closed &&
      runtime.nativeHost === host &&
      runtime.players instanceof ActorDirectory &&
      runtime.players.localIsObserver === true &&
      !runtime.state.network?.联机模式,
  );
}
function authorityCurrent(authority) {
  return (
    authority.active &&
    authorities.get(authority.runtime) === authority &&
    native(authority.runtime, authority.host) &&
    authority.runtime.players === authority.directory
  );
}
export function registerWorldBossExitsHost(runtime, host) {
  if (!native(runtime, host)) return false;
  requireValue(!authorities.has(runtime), 'BOSS_EXIT_HOST_ALREADY_REGISTERED');
  authorities.set(runtime, {
    runtime,
    host,
    directory: runtime.players,
    active: true,
    records: new Map(),
    sources: new WeakMap(),
    invalidRoot: null,
    installing: false,
  });
  return true;
}
export function cancelWorldBossExitsHost(runtime, host) {
  const authority = authorities.get(runtime);
  if (!authority || authority.host !== host) return false;
  authority.active = false;
  for (const record of authority.records.values()) {
    record.active = false;
    record.lease = null;
  }
  authority.records.clear();
  authorities.delete(runtime);
  return true;
}
export function isWorldBossExitsBusy(runtime) {
  const authority = authorities.get(runtime);
  return Boolean(
    authority &&
      (authority.invalidRoot ||
        authority.installing ||
        [...authority.records.values()].some((record) => record.invalid || record.busy)),
  );
}
function floorView(world, floor) {
  if (world.当前层数 === floor)
    return {
      dungeon: world.地牢,
      rooms: world.房间列表,
      roomMap: world.房间地图,
      monsters: world.所有怪物,
      timers: world.所有计时器,
    };
  const cached = world.所有地牢层.get(floor);
  return cached
    ? {
        dungeon: cached.地牢数组,
        rooms: cached.房间列表,
        roomMap: cached.房间地图,
        monsters: cached.所有怪物,
        timers: cached.所有计时器,
      }
    : null;
}
function sceneViews(record) {
  requireValue(nativeMap(record.layers));
  const values = new Map([[record.world.当前层数, floorView(record.world, record.world.当前层数)]]);
  for (const floor of Map.prototype.keys.call(record.layers))
    if (!values.has(floor)) values.set(floor, floorView(record.world, floor));
  requireValue(values.size <= 256);
  return [...values.values()].filter(Boolean);
}
function rootAuthorityCurrent(record) {
  const { runtime, state, world, authority } = record;
  if (
    !record.active ||
    !authorityCurrent(authority) ||
    runtime.state !== state ||
    state.world !== world ||
    state.game !== record.game ||
    runtime.rules !== record.rules ||
    runtime.types !== record.types ||
    runtime.data !== record.data ||
    runtime.platform !== record.platform ||
    runtime.types.单元格 !== record.Cell ||
    runtime.types[kinds.get(record.kind).type] !== record.Type ||
    runtime.data.单元格类型 !== record.cellTypes ||
    runtime.data.环境类型 !== record.environmentTypes ||
    runtime.data.材质 !== record.materials ||
    runtime.data.颜色表 !== record.colors ||
    record.rules.placement.位置是否可用 !== record.availableRule ||
    record.rules.placement.放置物品到单元格 !== record.cellPlacementRule ||
    record.rules.placement.放置物品到房间 !== record.roomPlacementRule
  )
    return false;
  return true;
}
function rootsCurrent(record) {
  const { world } = record;
  if (
    !rootAuthorityCurrent(record) ||
    world.所有地牢层 !== record.layers ||
    record.game.prng !== record.random
  )
    return false;
  const view = floorView(world, record.floor);
  return Boolean(
    view &&
      view.dungeon === record.dungeon &&
      view.rooms === record.rooms &&
      view.roomMap === record.roomMap &&
      nativeArray(view.monsters),
  );
}
function requireRoots(record) {
  requireValue(rootsCurrent(record), 'BOSS_EXIT_ROOT_STALE');
}
function leaseCurrent(record, lease) {
  return Boolean(
    lease &&
      record.lease === lease &&
      rootsCurrent(record) &&
      record.world.当前层数 === record.floor &&
      record.world.地牢 === record.dungeon &&
      record.world.地牢大小 === record.size &&
      getWorldFloorEpoch(record.runtime) === lease.epoch,
  );
}
function requireLease(record, lease) {
  requireValue(leaseCurrent(record, lease), 'BOSS_EXIT_LEASE_STALE');
}
function cellAt(record, position) {
  requireValue(point(position, record.size));
  const cell = record.dungeon[position.y]?.[position.x];
  requireValue(cell instanceof record.Cell && Object.getPrototypeOf(cell) === record.Cell.prototype);
  return cell;
}
function createRecord(authority, kind) {
  requireValue(authorityCurrent(authority) && kinds.has(kind), 'BOSS_EXIT_HOST_STALE');
  const runtime = authority.runtime,
    state = runtime.state,
    world = state.world,
    definition = kinds.get(kind),
    view = floorView(world, definition.floor);
  const size = view?.dungeon?.length;
  requireValue(
    nativeMap(world.所有地牢层) &&
      view &&
      Number.isSafeInteger(size) &&
      size >= 100 &&
      size <= 512 &&
      nativeArray(view.dungeon, 512) &&
      view.dungeon.every((row) => nativeArray(row, 512) && row.length === size) &&
      nativeArray(view.rooms) &&
      nativeArray(view.roomMap, 512) &&
      view.roomMap.length === size &&
      view.roomMap.every((row) => nativeArray(row, 512) && row.length === size) &&
      nativeArray(view.monsters),
  );
  const record = {
    authority,
    runtime,
    state,
    world,
    game: state.game,
    rules: runtime.rules,
    types: runtime.types,
    data: runtime.data,
    platform: runtime.platform,
    layers: world.所有地牢层,
    floor: definition.floor,
    kind,
    size,
    dungeon: view.dungeon,
    rooms: view.rooms,
    roomMap: view.roomMap,
    Cell: runtime.types.单元格,
    Type: runtime.types[definition.type],
    cellTypes: runtime.data.单元格类型,
    environmentTypes: runtime.data.环境类型,
    materials: runtime.data.材质,
    colors: runtime.data.颜色表,
    random: state.game.prng,
    availableRule: runtime.rules.placement.位置是否可用,
    cellPlacementRule: runtime.rules.placement.放置物品到单元格,
    roomPlacementRule: runtime.rules.placement.放置物品到房间,
    downIcon: runtime.state.render.楼梯图标.下楼,
    active: true,
    invalid: false,
    busy: null,
    lease: null,
    phase: 'alive',
    source: null,
    proof: null,
    origin: null,
    requested: null,
    roomIndex: null,
    exitRef: null,
    lastSpace: null,
  };
  requireValue(
    typeof record.Cell === 'function' &&
      typeof record.Type === 'function' &&
      typeof record.random === 'function',
  );
  if (kind === 'maze')
    requireValue(
      record.rooms.length === 0 && record.roomMap.every((row) => row.every((index) => index === -1)),
    );
  else {
    const matches = record.rooms.filter(sameFinalRoom);
    requireValue(matches.length === 1);
    record.finalRoom = matches[0];
    record.finalRoomIndex = record.rooms.indexOf(record.finalRoom);
  }
  if (world.当前层数 === record.floor) record.lease = Object.freeze({ epoch: getWorldFloorEpoch(runtime) });
  return record;
}
function prune(authority) {
  requireValue(authorityCurrent(authority), 'BOSS_EXIT_HOST_STALE');
  for (const [kind, record] of authority.records) {
    const view =
      authority.runtime.state === record.state &&
      authority.runtime.state.world === record.world &&
      floorView(record.world, record.floor);
    if (!view || view.dungeon !== record.dungeon) {
      if (record.source) authority.sources.delete(record.source);
      record.active = false;
      record.lease = null;
      authority.records.delete(kind);
    } else if (!rootsCurrent(record) && !rebaseFloorRoots(record, view)) requireRoots(record);
  }
  const invalid = authority.invalidRoot;
  if (
    invalid &&
    (authority.runtime.state !== invalid.state ||
      authority.runtime.state.world !== invalid.world ||
      floorView(invalid.world, invalid.floor)?.dungeon !== invalid.dungeon)
  )
    authority.invalidRoot = null;
}
function markInvalid(authority, record = null) {
  if (record) record.invalid = true;
  else {
    const state = authority.runtime.state,
      world = state.world;
    authority.invalidRoot = { state, world, floor: world.当前层数, dungeon: world.地牢 };
  }
}
function captureSourceProof(record, source) {
  requireRoots(record);
  requireValue(
    source &&
      Object.getPrototypeOf(source) === record.Type.prototype &&
      sourceMethod(source, record.Type.prototype, 'constructor') === record.Type,
  );
  const x = own(source, 'x'),
    y = own(source, 'y'),
    hp = own(source, '当前生命值');
  requireValue(
    point({ x, y }, record.size) &&
      Number.isFinite(hp) &&
      hp > 0 &&
      (record.kind !== 'archmage' || own(source, 'isClone') === false),
  );
  const proof = {
    prototype: record.Type.prototype,
    methods: new Map(methods.map((key) => [key, prototypeMethod(record.Type.prototype, key)])),
  };
  for (const [key, method] of proof.methods)
    requireValue(sourceMethod(source, proof.prototype, key) === method);
  const monsters = floorView(record.world, record.floor).monsters;
  requireValue(
    monsters.filter((item) => item === source).length === 1 &&
      own(cellAt(record, { x, y }), '关联怪物') === source,
  );
  let memberships = 0,
    listMemberships = 0;
  for (const view of sceneViews(record)) {
    requireValue(nativeArray(view.monsters));
    listMemberships += view.monsters.filter((item) => item === source).length;
    for (const row of view.dungeon)
      for (const cell of row) if (own(cell, '关联怪物') === source) memberships++;
  }
  requireValue(memberships === 1 && listMemberships === 1, 'BOSS_EXIT_SOURCE_ALIAS');
  return proof;
}
function requireLivingSource(record, expected = null) {
  const proof = captureSourceProof(record, record.source);
  requireValue(record.proof && proof.prototype === record.proof.prototype);
  for (const [key, method] of proof.methods) requireValue(record.proof.methods.get(key) === method);
  if (expected)
    requireValue(
      own(record.source, 'x') === expected.x &&
        own(record.source, 'y') === expected.y &&
        own(record.source, '当前生命值') === expected.hp,
      'BOSS_EXIT_CAPTURE_STALE',
    );
}
function requireRemovedSource(record, source, origin) {
  requireRoots(record);
  requireValue(
    source &&
      Object.getPrototypeOf(source) === record.proof.prototype &&
      Number.isFinite(own(source, '当前生命值')) &&
      own(source, '当前生命值') <= 0 &&
      own(source, 'x') === origin.x &&
      own(source, 'y') === origin.y,
  );
  for (const [key, method] of record.proof.methods)
    requireValue(sourceMethod(source, record.proof.prototype, key) === method);
  for (const view of sceneViews(record)) {
    requireValue(
      nativeArray(view.monsters) && !view.monsters.includes(source),
      'BOSS_EXIT_DEAD_SOURCE_RETAINED',
    );
    for (const row of view.dungeon)
      for (const cell of row) requireValue(own(cell, '关联怪物') !== source, 'BOSS_EXIT_SOURCE_ALIAS');
  }
}

/** Called only with the exact instance returned by a named producer's successful placement. */
export function registerGeneratedWorldBoss(runtime, host, kind, source) {
  const authority = authorities.get(runtime);
  requireValue(authority && authority.host === host && authorityCurrent(authority), 'BOSS_EXIT_HOST_STALE');
  let record;
  try {
    prune(authority);
    requireValue(!isWorldBossExitsBusy(runtime), 'BOSS_EXIT_BUSY');
    requireValue(kinds.has(kind) && runtime.state.world.当前层数 === kinds.get(kind).floor);
    requireValue(!authority.records.has(kind), 'BOSS_EXIT_SOURCE_DUPLICATE');
    record = createRecord(authority, kind);
    record.source = source;
    record.proof = captureSourceProof(record, source);
    if (kind === 'archmage')
      requireValue(inside({ x: own(source, 'x'), y: own(source, 'y') }, record.finalRoom));
    authority.records.set(kind, record);
    authority.sources.set(source, record);
    return true;
  } catch (error) {
    markInvalid(authority, authority.records.get(kind) ?? null);
    throw error;
  }
}

/** Old saves without this table can migrate ONLY on a genuine living before-damage callback.
 * Never sweep native classes, use a dead corpse, or infer an already-spent exit from floor layout. */
export function captureWorldBossExitDamage(runtime, source, kind) {
  const authority = authorities.get(runtime);
  if (!authority || !native(runtime) || !kinds.has(kind)) return null;
  requireValue(authorityCurrent(authority), 'BOSS_EXIT_HOST_STALE');
  // Capturing a ticket has not run damage, loot or placement. A rejected
  // callback must not poison later captures or an otherwise valid checkpoint.
  prune(authority);
  requireValue(!isWorldBossExitsBusy(runtime), 'BOSS_EXIT_BUSY');
  let record = authority.sources.get(source);
  if (record) requireValue(record.kind === kind, 'BOSS_EXIT_SOURCE_INVALID');
  else {
    if (
      authority.records.has(kind) ||
      runtime.state.world.当前层数 !== kinds.get(kind).floor ||
      !source ||
      Object.getPrototypeOf(source) !== runtime.types[kinds.get(kind).type]?.prototype
    )
      return null;
    const hp = own(source, '当前生命值', false);
    if (!Number.isFinite(hp) || hp <= 0 || (kind === 'archmage' && own(source, 'isClone', false) !== false))
      return null;
    record = createRecord(authority, kind);
    record.source = source;
    record.proof = captureSourceProof(record, source);
    if (kind === 'archmage' && !inside({ x: own(source, 'x'), y: own(source, 'y') }, record.finalRoom))
      return null;
    authority.records.set(kind, record);
    authority.sources.set(source, record);
  }
  requireValue(!record.invalid && !record.busy, 'BOSS_EXIT_BUSY');
  if (record.phase !== 'alive') return null;
  requireValue(own(source, '当前生命值') > 0, 'BOSS_EXIT_DEAD_SOURCE_RETAINED');
  requireLease(record, record.lease);
  requireLivingSource(record);
  const frame = {
    runtime,
    record,
    source,
    lease: record.lease,
    x: own(source, 'x'),
    y: own(source, 'y'),
    hp: own(source, '当前生命值'),
    active: false,
    used: false,
    requested: false,
  };
  const ticket = Object.freeze({
    generateMazeExit: (x, y) => requestMaze(frame, x, y),
    placeStairs: (room, icon, type) => requestArchmage(frame, room, icon, type),
  });
  captures.set(ticket, frame);
  return ticket;
}
function activeFrame(frame, kind) {
  return (
    frame.active &&
    !frame.used &&
    !frame.requested &&
    frame.record.kind === kind &&
    frame.record.busy === frame &&
    frame.record.phase === 'alive' &&
    leaseCurrent(frame.record, frame.lease)
  );
}
function requestMaze(frame, x, y) {
  if (!activeFrame(frame, 'maze')) return false;
  const record = frame.record;
  requireRemovedSource(record, frame.source, frame);
  requireValue(point({ x, y }, record.size) && Math.abs(x - frame.x) <= 1 && Math.abs(y - frame.y) <= 1);
  frame.requested = true;
  record.origin = { x: frame.x, y: frame.y };
  record.requested = { x, y };
  record.phase = 'pending';
  record.lastSpace = captureWorldExitRetrySpace(record.runtime);
  return attemptMaze(record, frame.lease);
}
function requestArchmage(frame, room, icon, type) {
  if (!activeFrame(frame, 'archmage')) return false;
  const record = frame.record;
  requireRemovedSource(record, frame.source, frame);
  requireValue(
    room === record.finalRoom &&
      sameFinalRoom(room) &&
      icon === record.downIcon &&
      type === record.cellTypes.楼梯下楼,
  );
  frame.requested = true;
  record.origin = { x: frame.x, y: frame.y };
  record.roomIndex = record.finalRoomIndex;
  record.phase = 'pending';
  record.lastSpace = captureWorldExitRetrySpace(record.runtime);
  return attemptArchmage(record, frame.lease, false);
}

/** The original sync leaf owns damage/loot/XP/RNG gates. Only an actual original exit request
 * creates retry authority; ordinary no-request deaths become inert retired receipts. */
export function runWorldBossExitDamage(runtime, ticket, operation) {
  requireValue(typeof operation === 'function', 'BOSS_EXIT_OPERATION_INVALID');
  if (ticket === null) return operation(null);
  const frame = captures.get(ticket);
  requireValue(frame && frame.runtime === runtime && !frame.active && !frame.used, 'BOSS_EXIT_CAPTURE_STALE');
  const record = frame.record;
  requireValue(!record.invalid && !record.busy && !isWorldBossExitsBusy(runtime), 'BOSS_EXIT_BUSY');
  requireLease(record, frame.lease);
  requireLivingSource(record, frame);
  frame.active = true;
  record.busy = frame;
  let completed = false;
  try {
    const result = operation(ticket);
    requireValue(!result || typeof result.then !== 'function', 'BOSS_EXIT_ASYNC_DAMAGE_UNSUPPORTED');
    requireLease(record, frame.lease);
    if (own(frame.source, '当前生命值') > 0) {
      requireValue(!frame.requested && record.phase === 'alive');
      requireLivingSource(record);
    } else {
      requireRemovedSource(record, frame.source, frame);
      if (!frame.requested) {
        record.phase = 'retired';
        record.origin = { x: frame.x, y: frame.y };
        record.requested = null;
        record.roomIndex = null;
      } else requireValue(record.phase === 'pending' || record.phase === 'placed');
      record.authority.sources.delete(frame.source);
      record.source = null;
      record.proof = null;
      if (record.phase === 'placed') requireExit(record, record.exitRef);
    }
    completed = true;
    return result;
  } catch (error) {
    markInvalid(record.authority, record);
    throw error;
  } finally {
    frame.active = false;
    frame.used = true;
    if (completed) record.busy = null;
  }
}

function available(record, lease, x, y, considerBodies = false) {
  requireLease(record, lease);
  if (!point({ x, y }, record.size)) return false;
  const cell = cellAt(record, { x, y }),
    item = own(cell, '关联物品');
  if (
    ![record.cellTypes.房间, record.cellTypes.走廊, record.cellTypes.门].includes(own(cell, '背景类型')) ||
    (item && item.阻碍怪物) ||
    own(cell, '关联怪物')
  )
    return false;
  for (const body of record.authority.directory.list())
    if (isWorldActor(record.runtime, body)) {
      if (considerBodies && body.position.x === x && body.position.y === y) return false;
      if (body.activePets.some((pet) => pet.x === x && pet.y === y && pet.层数 === record.floor))
        return false;
    }
  requireLease(record, lease);
  return true;
}
function placementPorts(record, lease) {
  const check = () => requireLease(record, lease);
  return {
    legacyReceiver: undefined,
    world: {
      get dungeonSize() {
        check();
        return record.size;
      },
      get dungeon() {
        check();
        return record.dungeon;
      },
      get timers() {
        check();
        return record.world.所有计时器;
      },
      get portals() {
        check();
        return record.world.所有传送门;
      },
    },
    cellTypes: { room: record.cellTypes.房间, corridor: record.cellTypes.走廊, door: record.cellTypes.门 },
    environmentTypes: { lava: record.environmentTypes.岩浆, water: record.environmentTypes.水 },
    materials: { iron: record.materials.铁质 },
    types: {
      rangedPlant: record.types.远射植物,
      guardPlant: record.types.护卫植物,
      monsterSpawner: record.types.刷怪笼,
      switchPulser: record.types.开关脉冲器,
      sensor: record.types.侦测器,
      generator: record.types.发生器,
      immersivePortal: record.types.沉浸式传送门,
    },
    rules: {
      getPositionAvailable: () => (x, y, bodies) =>
        available(record, lease, x, y, bodies || record.kind === 'archmage'),
    },
    presentation: { getDraw: () => check },
    effects: { getScheduleGridEffects: () => check },
    notifications: { getAddLog: () => check },
    random() {
      check();
      const value = Reflect.apply(record.random, undefined, []);
      check();
      requireValue(Number.isFinite(value) && value >= 0 && value < 1, 'BOSS_EXIT_RANDOM_INVALID');
      return value;
    },
  };
}
function requireItemAliases(record, item, id) {
  let memberships = 0;
  for (const view of sceneViews(record)) {
    for (const row of view.dungeon) for (const cell of row) if (own(cell, '关联物品') === item) memberships++;
    requireValue(!view.timers?.includes(item), 'BOSS_EXIT_STAIR_ALIAS');
  }
  requireValue(memberships === 1 && !record.world.所有传送门.includes(item), 'BOSS_EXIT_STAIR_ALIAS');
  for (const body of record.authority.directory.list()) {
    for (const map of [body.inventory, body.equipment]) {
      requireValue(nativeMap(map));
      for (const value of Map.prototype.values.call(map))
        if (value)
          requireValue(
            value !== item && own(value, '唯一标识', false) !== id,
            'BOSS_EXIT_PRIVATE_STAIR_ALIAS',
          );
    }
    requireValue(!body.activePets.includes(item), 'BOSS_EXIT_PRIVATE_STAIR_ALIAS');
  }
}
function captureExit(record, item, position, restoring = false) {
  requireRoots(record);
  const cell = cellAt(record, position);
  requireValue(
    item &&
      Object.getPrototypeOf(item) === Object.prototype &&
      own(cell, '类型') === record.cellTypes.楼梯下楼 &&
      own(cell, '关联物品') === item &&
      !own(cell, '关联怪物'),
  );
  const descriptors = Object.getOwnPropertyDescriptors(item);
  requireValue(
    Reflect.ownKeys(descriptors).every(
      (key) => typeof key === 'string' && Object.hasOwn(descriptors[key], 'value'),
    ),
  );
  const id = own(item, '唯一标识'),
    expected = Symbol.for(
      record.kind === 'maze' && !restoring ? '楼梯_下楼' : `楼梯_${record.cellTypes.楼梯下楼}`,
    );
  requireValue(id === expected || (restoring && record.kind === 'maze' && id === Symbol.for('楼梯_下楼')));
  requireValue(
    own(item, '类型') === '楼梯' &&
      !getItemOwner(item) &&
      own(item, '颜色表') === record.colors &&
      nativeMap(own(item, '自定义数据')) &&
      item.自定义数据.size === 0 &&
      own(item, '能否拾起') === false &&
      own(item, '是否正常物品') === false &&
      own(item, '已装备') === false &&
      own(item, '装备槽位') === null &&
      own(item, '堆叠数量') === 1 &&
      own(item, '最大堆叠数量') === 1 &&
      typeof own(item, '获取名称') === 'function',
  );
  const x = own(item, 'x', false),
    y = own(item, 'y', false),
    hasPosition = x !== undefined || y !== undefined;
  requireValue(hasPosition ? x === position.x && y === position.y : restoring);
  const use = own(item, '使用');
  requireValue(
    typeof use === 'function' && descriptors.使用.writable === true && (restoring || use === refuse),
  );
  requireItemAliases(record, item, id);
  return {
    item,
    cell,
    x: position.x,
    y: position.y,
    id,
    data: item.自定义数据,
    use,
    name: item.获取名称,
    hasPosition,
  };
}
function requireExit(record, source) {
  requireValue(source, 'BOSS_EXIT_STAIR_MISSING');
  const current = captureExit(
    record,
    source.item,
    source,
    source.hasPosition === false || source.id === Symbol.for(`楼梯_${record.cellTypes.楼梯下楼}`),
  );
  requireValue(
    current.cell === source.cell &&
      current.id === source.id &&
      current.data === source.data &&
      current.use === source.use &&
      current.name === source.name &&
      current.hasPosition === source.hasPosition,
    'BOSS_EXIT_STAIR_STALE',
  );
  requireValue(current.use === refuse, 'BOSS_EXIT_STAIR_USE_UNSAFE');
}
function inspectPlacement(record, item, placed) {
  requireRoots(record);
  requireValue(placed === true || placed === false);
  if (!placed) {
    requireValue(
      own(item, 'x', false) === undefined && own(item, 'y', false) === undefined,
      'BOSS_EXIT_PARTIAL_PLACEMENT',
    );
    for (const view of sceneViews(record))
      for (const row of view.dungeon)
        for (const cell of row) requireValue(own(cell, '关联物品') !== item, 'BOSS_EXIT_PARTIAL_PLACEMENT');
    requireValue(
      !record.world.所有计时器.includes(item) && !record.world.所有传送门.includes(item),
      'BOSS_EXIT_PARTIAL_PLACEMENT',
    );
    return false;
  }
  const position = { x: own(item, 'x'), y: own(item, 'y') };
  requireValue(record.kind === 'maze' || inside(position, record.finalRoom));
  record.exitRef = captureExit(record, item, position);
  record.phase = 'placed';
  return true;
}
function nearestMazeExit(record, lease) {
  requireLease(record, lease);
  const empty = (x, y) => available(record, lease, x, y, true) && !own(cellAt(record, { x, y }), '关联物品');
  if (empty(record.requested.x, record.requested.y)) return record.requested;
  const model = buildLocalFloorModel(record.runtime),
    switches = { redBlue: record.world.红蓝开关状态, greenPurple: record.world.绿紫开关状态 };
  const seen = new Uint8Array(record.size * record.size),
    queue = new Uint32Array(record.size * record.size);
  let length = 1;
  queue[0] = record.origin.y * record.size + record.origin.x;
  seen[queue[0]] = 1;
  for (let head = 0; head < length; head++) {
    const index = queue[head],
      x = index % record.size,
      y = Math.floor(index / record.size);
    if (empty(x, y)) return { x, y };
    for (const [dx, dy] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
      [1, -1],
      [1, 1],
      [-1, 1],
      [-1, -1],
    ]) {
      const nx = x + dx,
        ny = y + dy;
      if (!point({ x: nx, y: ny }, record.size)) continue;
      const next = ny * record.size + nx;
      if (seen[next] || !canStep(model, switches, x, y, nx, ny)) continue;
      seen[next] = 1;
      queue[length++] = next;
    }
  }
  requireLease(record, lease);
  return null;
}
function attemptMaze(record, lease) {
  requireLease(record, lease);
  const target = nearestMazeExit(record, lease);
  if (!target) return false;
  let called = false,
    placed = false;
  const nativePlacement = placementPorts(record, lease);
  generateMazeExit(
    {
      world: record.world,
      colors: record.colors,
      stairIcons: { down: record.downIcon },
      cellTypes: { downstairs: record.cellTypes.楼梯下楼 },
      floors: { switch: refuse },
      placement: {
        isPositionAvailable: (x, y) =>
          x === target.x &&
          y === target.y &&
          available(record, lease, x, y, true) &&
          !own(cellAt(record, { x, y }), '关联物品'),
        placeItemInCell(item, x, y, type) {
          requireLease(record, lease);
          requireValue(!called && x === target.x && y === target.y && type === record.cellTypes.楼梯下楼);
          called = true;
          item.使用 = refuse;
          placed = inspectPlacement(record, item, placeItemInCell(nativePlacement, item, x, y, type));
          requireLease(record, lease);
          return placed;
        },
      },
    },
    target.x,
    target.y,
  );
  requireLease(record, lease);
  return placed;
}
function findArchmageSpace(record, lease) {
  requireLease(record, lease);
  for (let y = record.finalRoom.y; y < record.finalRoom.y + record.finalRoom.h; y++)
    for (let x = record.finalRoom.x; x < record.finalRoom.x + record.finalRoom.w; x++)
      if (
        available(record, lease, x, y, true) &&
        !own(cellAt(record, { x, y }), '关联物品') &&
        own(cellAt(record, { x, y }), '环境') !== record.environmentTypes.岩浆
      )
        return { x, y };
  return null;
}
function attemptArchmage(record, lease, retry) {
  requireLease(record, lease);
  requireValue(record.rooms[record.roomIndex] === record.finalRoom && sameFinalRoom(record.finalRoom));
  if (retry && !findArchmageSpace(record, lease)) return false;
  const nativePlacement = placementPorts(record, lease);
  let called = false,
    placed = false;
  placeStairs(
    {
      legacyReceiver: undefined,
      data: { colors: record.colors, downstairs: record.cellTypes.楼梯下楼 },
      world: { currentFloor: record.floor },
      floors: { switchFloor: refuse },
      placement: {
        placeItemInRoom(item, room, type) {
          requireLease(record, lease);
          requireValue(!called && room === record.finalRoom && type === record.cellTypes.楼梯下楼);
          called = true;
          item.使用 = refuse;
          placed = inspectPlacement(record, item, placeItemInRoom(nativePlacement, item, room, type));
          if (!placed) {
            // Preserve the original twenty random samples first. Only a proved ordinary
            // refusal may use this deterministic fallback, on the very same original stair.
            // One real free cell must permit progress even when every random sample misses it.
            const target = findArchmageSpace(record, lease);
            if (target)
              placed = inspectPlacement(
                record,
                item,
                placeItemInCell(nativePlacement, item, target.x, target.y, type),
              );
          }
          requireLease(record, lease);
          return placed;
        },
      },
    },
    record.finalRoom,
    record.downIcon,
    record.cellTypes.楼梯下楼,
  );
  requireLease(record, lease);
  requireValue(called);
  return placed;
}
function requireThinRecord(record) {
  requireRoots(record);
  requireValue(!record.invalid && !record.busy, 'BOSS_EXIT_BUSY');
  if (record.phase === 'alive') {
    requireLivingSource(record);
    return;
  }
  requireValue(record.source === null && record.proof === null && point(record.origin, record.size));
  // This is absence validation for a declared receipt, never class-based source discovery.
  requireValue(
    !floorView(record.world, record.floor).monsters.some(
      (source) =>
        Object.getPrototypeOf(source) === record.Type.prototype &&
        (record.kind === 'maze' || own(source, 'isClone', false) !== true),
    ),
    'BOSS_EXIT_DEAD_SOURCE_RETAINED',
  );
  if (record.phase === 'placed') requireExit(record, record.exitRef);
}

function validRoomGrid(value, size) {
  return (
    nativeArray(value, 512) &&
    value.length === size &&
    value.every((row) => nativeArray(row, 512) && row.length === size)
  );
}

/** A replaced floor-cache container may retain the same live dungeon and boss receipt. */
function rebaseFloorRoots(record, view) {
  const world = record.world,
    layers = world.所有地牢层;
  if (
    record.invalid ||
    record.busy ||
    !rootAuthorityCurrent(record) ||
    record.game.prng !== record.random ||
    !nativeMap(layers) ||
    view?.dungeon !== record.dungeon ||
    !nativeArray(view.rooms) ||
    !validRoomGrid(view.roomMap, record.size) ||
    !nativeArray(view.monsters)
  )
    return false;

  let finalRoom = null,
    finalRoomIndex = null;
  if (record.kind === 'maze') {
    if (view.rooms.length !== 0 || view.roomMap.some((row) => row.some((room) => room !== -1))) return false;
  } else {
    const matches = view.rooms.filter(sameFinalRoom);
    if (matches.length !== 1) return false;
    finalRoom = matches[0];
    finalRoomIndex = view.rooms.indexOf(finalRoom);
  }

  const candidate = {
    ...record,
    layers,
    rooms: view.rooms,
    roomMap: view.roomMap,
    ...(record.kind === 'archmage'
      ? {
          finalRoom,
          finalRoomIndex,
          roomIndex: record.phase === 'pending' || record.phase === 'placed' ? finalRoomIndex : null,
        }
      : {}),
  };
  try {
    requireThinRecord(candidate);
  } catch {
    return false;
  }

  record.layers = candidate.layers;
  record.rooms = candidate.rooms;
  record.roomMap = candidate.roomMap;
  if (record.kind === 'archmage') {
    record.finalRoom = candidate.finalRoom;
    record.finalRoomIndex = candidate.finalRoomIndex;
    record.roomIndex = candidate.roomIndex;
  }
  return true;
}

// Respawning does not change floors. Prove just the live source before any
// actor writes, then issue a new lease only for that same record.
export function prepareBossExitRespawn(runtime, host) {
  const authority = authorities.get(runtime);
  requireValue(authority?.host === host && authorityCurrent(authority), 'BOSS_EXIT_HOST_STALE');
  const floor = runtime.state.world.当前层数;
  const record = [...authority.records.values()].find((entry) => entry.floor === floor);
  if (!record) return null;
  requireThinRecord(record);
  return () => {
    requireValue(authority.records.get(record.kind) === record && record.world.当前层数 === floor,
      'BOSS_EXIT_ROOT_STALE');
    requireThinRecord(record);
    record.lastSpace = null;
    record.lease = Object.freeze({ epoch: getWorldFloorEpoch(runtime) });
  };
}

export function renewWorldBossExits(runtime, host) {
  const authority = authorities.get(runtime);
  if (!authority || authority.host !== host) return false;
  prune(authority);
  requireValue(!isWorldBossExitsBusy(runtime), 'BOSS_EXIT_BUSY');
  for (const record of authority.records.values()) {
    requireThinRecord(record);
    if (record.lease?.epoch !== getWorldFloorEpoch(runtime)) record.lastSpace = null;
    record.lease =
      record.floor === runtime.state.world.当前层数
        ? Object.freeze({ epoch: getWorldFloorEpoch(runtime) })
        : null;
  }
  return true;
}
export function hasPendingWorldBossExit(runtime) {
  const authority = authorities.get(runtime);
  return Boolean(
    authority &&
      authorityCurrent(authority) &&
      [...authority.records.values()].some(
        (record) =>
          record.active && record.floor === runtime.state.world.当前层数 && record.phase === 'pending',
      ),
  );
}
export function retryWorldBossExits(runtime, host, { space } = {}) {
  const authority = authorities.get(runtime),
    empty = () => Object.freeze({ attempted: 0, placed: 0, pending: 0 });
  if (!authority || authority.host !== host) return empty();
  prune(authority);
  requireValue(!isWorldBossExitsBusy(runtime), 'BOSS_EXIT_BUSY');
  const record = [...authority.records.values()].find(
    (value) => value.floor === runtime.state.world.当前层数 && value.phase === 'pending',
  );
  if (!record) return empty();
  requireValue(space && typeof space === 'object', 'BOSS_EXIT_SPACE_INVALID');
  if (record.lastSpace === space) return Object.freeze({ attempted: 0, placed: 0, pending: 1 });
  requireThinRecord(record);
  const lease = record.lease;
  requireLease(record, lease);
  const busy = Object.freeze({});
  record.busy = busy;
  record.lastSpace = space;
  let completed = false;
  try {
    const placed = record.kind === 'maze' ? attemptMaze(record, lease) : attemptArchmage(record, lease, true);
    requireLease(record, lease);
    if (placed) requireExit(record, record.exitRef);
    completed = true;
    return Object.freeze({ attempted: 1, placed: Number(placed), pending: Number(!placed) });
  } catch (error) {
    markInvalid(authority, record);
    throw error;
  } finally {
    if (completed) record.busy = null;
  }
}
export function snapshotWorldBossExits(runtime) {
  const authority = authorities.get(runtime);
  if (!authority) return readBossExitState({ version: 1, sources: [] });
  prune(authority);
  requireValue(!isWorldBossExitsBusy(runtime), 'BOSS_EXIT_BUSY');
  const sources = [...authority.records.values()]
    .sort((left, right) => left.floor - right.floor)
    .map((record) => {
      requireThinRecord(record);
      return {
        floor: record.floor,
        kind: record.kind,
        phase: record.phase,
        monsterIndex:
          record.phase === 'alive'
            ? floorView(record.world, record.floor).monsters.indexOf(record.source)
            : null,
        origin:
          record.phase === 'alive'
            ? { x: own(record.source, 'x'), y: own(record.source, 'y') }
            : { ...record.origin },
        requested: record.requested ? { ...record.requested } : null,
        roomIndex: record.roomIndex,
        exit: record.exitRef ? { x: record.exitRef.x, y: record.exitRef.y } : null,
      };
    });
  return readBossExitState({ version: 1, sources });
}

/** Validate all graph bindings while detached; no wrappers, placement, PRNG, UI or authority writes. */
export function prepareWorldBossExitsRestore(runtime, host, saved) {
  const authority = authorities.get(runtime);
  requireValue(
    authority &&
      authority.host === host &&
      authorityCurrent(authority) &&
      authority.records.size === 0 &&
      !isWorldBossExitsBusy(runtime),
    'BOSS_EXIT_RESTORE_NOT_FRESH',
  );
  const state = readBossExitState(saved),
    records = [],
    preparedSources = [];
  for (const entry of state.sources) {
    const record = createRecord(authority, entry.kind);
    record.phase = entry.phase;
    record.origin = { ...entry.origin };
    record.requested = entry.requested ? { ...entry.requested } : null;
    record.roomIndex = entry.roomIndex;
    requireValue(
      point(record.origin, record.size) && (!record.requested || point(record.requested, record.size)),
    );
    if (entry.phase === 'alive') {
      record.source = floorView(record.world, record.floor).monsters[entry.monsterIndex];
      record.proof = captureSourceProof(record, record.source);
      requireValue(own(record.source, 'x') === entry.origin.x && own(record.source, 'y') === entry.origin.y);
      preparedSources.push({
        record,
        source: record.source,
        x: entry.origin.x,
        y: entry.origin.y,
        hp: own(record.source, '当前生命值'),
      });
    } else {
      requireValue(
        !floorView(record.world, record.floor).monsters.some(
          (source) =>
            Object.getPrototypeOf(source) === record.Type.prototype &&
            (record.kind === 'maze' || own(source, 'isClone', false) !== true),
        ),
        'BOSS_EXIT_DEAD_SOURCE_RETAINED',
      );
      if (record.roomIndex !== null)
        requireValue(record.kind === 'archmage' && record.rooms[record.roomIndex] === record.finalRoom);
      if (entry.phase === 'placed') {
        const cell = cellAt(record, entry.exit);
        record.exitRef = captureExit(record, own(cell, '关联物品'), entry.exit, true);
      }
    }
    records.push(record);
  }
  const token = Object.freeze({});
  restoreTokens.set(token, {
    authority,
    runtime,
    host,
    records,
    preparedSources,
    state: runtime.state,
    world: runtime.state.world,
    dungeon: runtime.state.world.地牢,
    directory: runtime.players,
    epoch: getWorldFloorEpoch(runtime),
  });
  return token;
}
export function restoreWorldBossExits(runtime, host, token) {
  const prepared = restoreTokens.get(token);
  restoreTokens.delete(token);
  requireValue(prepared && prepared.runtime === runtime && prepared.host === host, 'BOSS_EXIT_RESTORE_TOKEN');
  const { authority, records, preparedSources } = prepared;
  requireValue(
    authorityCurrent(authority) &&
      authority.records.size === 0 &&
      !isWorldBossExitsBusy(runtime) &&
      runtime.state === prepared.state &&
      runtime.state.world === prepared.world &&
      prepared.world.地牢 === prepared.dungeon &&
      runtime.players === prepared.directory &&
      getWorldFloorEpoch(runtime) === prepared.epoch,
    'BOSS_EXIT_RESTORE_STALE',
  );
  // Revalidate all records before the first harmless-use descriptor or registry write.
  for (const record of records) {
    requireRoots(record);
    if (record.exitRef) {
      const current = captureExit(record, record.exitRef.item, record.exitRef, true);
      requireValue(
        current.cell === record.exitRef.cell &&
          current.id === record.exitRef.id &&
          current.use === record.exitRef.use &&
          current.name === record.exitRef.name &&
          current.data === record.exitRef.data &&
          current.hasPosition === record.exitRef.hasPosition,
      );
    }
  }
  for (const source of preparedSources) {
    requireValue(source.record.source === source.source);
    requireLivingSource(source.record, source);
  }
  authority.installing = true;
  let completed = false;
  try {
    for (const record of records) {
      if (record.exitRef) {
        record.exitRef.item.使用 = refuse;
        record.exitRef.use = refuse;
      }
      authority.records.set(record.kind, record);
      if (record.source) authority.sources.set(record.source, record);
      record.lease =
        record.floor === runtime.state.world.当前层数 ? Object.freeze({ epoch: prepared.epoch }) : null;
    }
    completed = true;
    return true;
  } catch (error) {
    for (const record of records) record.invalid = true;
    markInvalid(authority);
    throw error;
  } finally {
    if (completed) authority.installing = false;
  }
}
