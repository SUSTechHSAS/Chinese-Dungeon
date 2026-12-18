import { isWorldActor } from './actor-rules.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { captureWorldExitRetrySpace } from './world-exit-retry-space.js';
import {
  getWorldActorMonsterDamageCredit,
  getWorldActorMonsterDamageCheck,
  invokeGuardedMonsterDamage,
  invokeWorldActorMonsterDamage,
} from './monster-damage-credit.js';
import { markLocalIlluminationStale } from './lighting.js';
import { getItemOwner } from '../features/items/ownership.js';
import { interactWithMagicCrystal } from '../features/items/special-object-interactions.js';
import { generateWizardFinalPortal } from '../features/world/wizard-library-objectives.js';
import { generateFinalBossPortal } from '../features/world/final-boss-objectives.js';
import { placeItemInRoom, placeItemInCell } from '../features/world/item-placement.js';
import { readSpecialFloorObjectiveState } from '../features/world/special-floor-objective-state.js';

const authorities = new WeakMap();
const restoreTokens = new WeakMap();
const roomPlacementIron = Symbol('library-room-placement-without-cell-rust');
const crystalRooms = new Map([
  ['火焰', ['火焰之径', '火焰宝库']],
  ['冰霜', ['冰霜书库', '冰霜宝库']],
  ['奥术', ['奥术回廊', '奥术宝库']],
  ['剧毒', ['剧毒档案室', '剧毒宝库']],
]);
const fail = (code) => Object.assign(new TypeError('Native special floor: ' + code), { code });
const requireValue = (condition, code = 'SPECIAL_FLOOR_SOURCE_INVALID') => {
  if (!condition) throw fail(code);
};
const own = (object, key) => {
  const descriptor = object && Object.getOwnPropertyDescriptor(object, key);
  requireValue(descriptor && Object.hasOwn(descriptor, 'value'));
  return descriptor.value;
};
const methodAt = (object, prototype, key) => {
  const descriptor = Object.getOwnPropertyDescriptor(object, key);
  if (!descriptor) return own(prototype, key);
  requireValue(Object.hasOwn(descriptor, 'value'));
  return descriptor.value;
};
const identity = (value) => typeof value === 'string' && value.length > 0 && value.length <= 256;
const point = (x, y, size) =>
  Number.isSafeInteger(x) && Number.isSafeInteger(y) && x >= 0 && y >= 0 && x < size && y < size;
const nativeMap = (value) =>
  value instanceof Map &&
  Object.getPrototypeOf(value) === Map.prototype &&
  Reflect.ownKeys(value).length === 0;
const nativeArray = (value) => Array.isArray(value) && Object.getPrototypeOf(value) === Array.prototype;
const mapGet = (map, key) => Map.prototype.get.call(map, key);
const mapSet = (map, key, value) => Map.prototype.set.call(map, key, value);

function authorityCurrent(authority) {
  const { runtime, host } = authority;
  return (
    authority.active &&
    authorities.get(runtime) === authority &&
    !runtime.disposed &&
    runtime.nativeHost === host &&
    !host.closed &&
    runtime.players === authority.directory &&
    authority.directory.localIsObserver === true &&
    !runtime.state.network?.联机模式
  );
}

/** This registry owns shared floor sources, not an actor or the generation leader's permission. */
export function registerWorldSpecialFloorObjectivesHost(runtime, host) {
  if (
    !runtime ||
    runtime.disposed ||
    runtime.players?.localIsObserver !== true ||
    runtime.nativeHost !== host ||
    !host ||
    host.closed ||
    runtime.state.network?.联机模式
  )
    return false;
  if (authorities.has(runtime)) throw fail('SPECIAL_FLOOR_HOST_ALREADY_REGISTERED');
  authorities.set(runtime, { runtime, host, directory: runtime.players, active: true, floors: new Map() });
  return true;
}

export function cancelWorldSpecialFloorObjectivesHost(runtime, host) {
  const authority = authorities.get(runtime);
  if (!authority || authority.host !== host) return false;
  authority.active = false;
  for (const record of authority.floors.values()) {
    record.active = false;
    record.lease = null;
  }
  authority.floors.clear();
  authorities.delete(runtime);
  return true;
}

/** A synchronous source mutation is not a checkpoint boundary, even without an actor lock. */
export function isWorldSpecialFloorObjectivesBusy(runtime) {
  const authority = authorities.get(runtime);
  return Boolean(
    authority &&
      [...authority.floors.values()].some(
        (record) => record.busy || record.guards.some((source) => source.busy),
      ),
  );
}

function floorView(world, floor) {
  if (floor === world.当前层数)
    return {
      dungeon: world.地牢,
      rooms: world.房间列表,
      roomMap: world.房间地图,
      monsters: world.所有怪物,
    };
  const cached = world.所有地牢层.get(floor);
  return cached
    ? {
        dungeon: cached.地牢数组,
        rooms: cached.房间列表,
        roomMap: cached.房间地图,
        monsters: cached.所有怪物,
      }
    : null;
}

function rootsCurrent(record) {
  const { authority, runtime, state, world } = record;
  if (
    !record.active ||
    record.invalid ||
    !authorityCurrent(authority) ||
    runtime.state !== state ||
    state.world !== world ||
    state.game !== record.game ||
    runtime.rules !== record.rules ||
    runtime.types !== record.types ||
    runtime.data !== record.data ||
    runtime.platform !== record.platform ||
    world.所有地牢层 !== record.layers ||
    record.types.单元格 !== record.Cell ||
    record.types.魔法水晶 !== record.Crystal ||
    record.types.皇家守卫 !== record.Guard ||
    record.types.怪物 !== record.Monster ||
    record.types.传送门 !== record.Portal ||
    record.types.折跃门 !== record.WarpGate ||
    record.data.单元格类型 !== record.cellTypes ||
    record.data.环境类型 !== record.environmentTypes ||
    record.data.材质 !== record.materials
  )
    return false;
  const view = floorView(world, record.floor);
  return Boolean(
    view && view.dungeon === record.dungeon && view.rooms === record.rooms && view.roomMap === record.roomMap,
  );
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
  requireValue(leaseCurrent(record, lease), 'SPECIAL_FLOOR_LEASE_STALE');
}

function requireCell(record, x, y) {
  requireValue(point(x, y, record.size));
  const cell = record.dungeon[y]?.[x];
  requireValue(cell instanceof record.Cell && Object.getPrototypeOf(cell) === record.Cell.prototype);
  return cell;
}

function findRoom(rooms, name) {
  const matches = rooms.filter((room) => own(room, '名称') === name);
  requireValue(matches.length === 1);
  return matches[0];
}

function createRecord(authority, floor, kind) {
  const { runtime } = authority;
  requireValue(authorityCurrent(authority), 'SPECIAL_FLOOR_HOST_STALE');
  const state = runtime.state,
    world = state.world,
    view = floorView(world, floor),
    size = view?.dungeon?.length;
  requireValue(
    (kind === 'library' && floor === 10) || (kind === 'final' && floor === 15),
    'SPECIAL_FLOOR_KIND_INVALID',
  );
  requireValue(
    world.所有地牢层 instanceof Map &&
      view &&
      nativeArray(view.dungeon) &&
      Number.isSafeInteger(size) &&
      size > 0 &&
      size <= 512 &&
      view.dungeon.every((row) => nativeArray(row) && row.length === size) &&
      nativeArray(view.rooms) &&
      nativeArray(view.roomMap) &&
      view.roomMap.length === size &&
      view.roomMap.every((row) => nativeArray(row) && row.length === size) &&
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
    floor,
    kind,
    size,
    dungeon: view.dungeon,
    rooms: view.rooms,
    roomMap: view.roomMap,
    Cell: runtime.types.单元格,
    Crystal: runtime.types.魔法水晶,
    Guard: runtime.types.皇家守卫,
    Monster: runtime.types.怪物,
    Portal: runtime.types.传送门,
    WarpGate: runtime.types.折跃门,
    cellTypes: runtime.data.单元格类型,
    environmentTypes: runtime.data.环境类型,
    materials: runtime.data.材质,
    active: true,
    invalid: false,
    busy: null,
    lease: null,
    crystals: [],
    guards: [],
    portal: null,
    portalCreated: false,
    exitState: 'locked',
    lastSpace: null,
  };
  requireValue(typeof record.Cell === 'function' && record.Cell.prototype);
  if (kind === 'library') {
    requireValue(typeof record.Crystal === 'function' && typeof record.WarpGate === 'function');
    record.centerRoom = findRoom(record.rooms, '中央大厅');
    record.finalRoom = findRoom(record.rooms, '最终秘室');
    for (const names of crystalRooms.values()) for (const name of names) findRoom(record.rooms, name);
  } else {
    requireValue(typeof record.Guard === 'function' && typeof record.Monster === 'function');
    requireValue(typeof record.Portal === 'function');
  }
  return record;
}

function itemIdentity(item) {
  const uid = own(item, '唯一标识');
  requireValue(typeof uid === 'symbol');
  const id = String(uid);
  requireValue(identity(id));
  return { uid, id };
}

function captureCrystal(record, crystal, crystalId = null) {
  requireValue(Object.getPrototypeOf(crystal) === record.Crystal.prototype && !getItemOwner(crystal));
  const data = own(crystal, '自定义数据');
  requireValue(nativeMap(data));
  const x = own(crystal, 'x'),
    y = own(crystal, 'y'),
    family = mapGet(data, '水晶ID'),
    rooms = mapGet(data, '管辖房间'),
    expectedRooms = crystalRooms.get(family);
  requireValue(nativeMap(data) && expectedRooms && (!crystalId || crystalId === family));
  requireValue(
    mapGet(data, '已摧毁') === false &&
      nativeArray(rooms) &&
      rooms.length === expectedRooms.length &&
      expectedRooms.every((name, index) => own(rooms, index) === name),
  );
  const cell = requireCell(record, x, y);
  requireValue(own(cell, '关联物品') === crystal);
  requireValue(typeof own(crystal, '名称') === 'string');
  const interactionMethod = own(record.Crystal.prototype, '尝试互动');
  requireValue(
    typeof interactionMethod === 'function' &&
      methodAt(crystal, record.Crystal.prototype, '尝试互动') === interactionMethod,
  );
  return {
    ...itemIdentity(crystal),
    crystalId: family,
    x,
    y,
    crystal,
    data,
    rooms,
    cell,
    interactionMethod,
    destroyed: false,
  };
}

function requireCrystal(record, source, interaction = false) {
  if (!source.crystal) {
    requireValue(source.destroyed === true, 'SPECIAL_FLOOR_RECEIPT_INVALID');
    return;
  }
  const crystal = source.crystal;
  requireValue(
    Object.getPrototypeOf(crystal) === record.Crystal.prototype &&
      own(crystal, '唯一标识') === source.uid &&
      own(crystal, '自定义数据') === source.data &&
      nativeMap(source.data) &&
      own(crystal, 'x') === source.x &&
      own(crystal, 'y') === source.y &&
      mapGet(source.data, '水晶ID') === source.crystalId &&
      mapGet(source.data, '管辖房间') === source.rooms &&
      crystalRooms.get(source.crystalId).every((name, index) => own(source.rooms, index) === name) &&
      typeof own(crystal, '名称') === 'string' &&
      own(record.Crystal.prototype, '尝试互动') === source.interactionMethod &&
      methodAt(crystal, record.Crystal.prototype, '尝试互动') === source.interactionMethod &&
      !getItemOwner(crystal),
  );
  const destroyed = mapGet(source.data, '已摧毁');
  requireValue(typeof destroyed === 'boolean');
  if (interaction) {
    requireValue(!source.destroyed || destroyed === true);
    return;
  }
  requireValue(destroyed === source.destroyed);
  requireValue(
    source.destroyed ? own(source.cell, '关联物品') !== crystal : own(source.cell, '关联物品') === crystal,
  );
}

function skillRemaining(guard) {
  const remaining = own(guard, '技能冷却剩余'),
    slash = own(remaining, '居合斩'),
    summon = own(remaining, '召唤');
  requireValue(Object.getPrototypeOf(remaining) === Object.prototype && Object.keys(remaining).length === 2);
  requireValue(
    Number.isSafeInteger(slash) &&
      slash >= 0 &&
      slash <= 5 &&
      Number.isSafeInteger(summon) &&
      summon >= 0 &&
      summon <= 8,
  );
  return { slash, summon };
}

function requireGuardShape(record, guard, restoring = false) {
  const cooldown = own(guard, '技能冷却');
  requireValue(Object.getPrototypeOf(cooldown) === Object.prototype && Object.keys(cooldown).length === 2);
  requireValue(
    Object.getPrototypeOf(guard) === record.Guard.prototype &&
      own(guard, '基础生命值') === 200 &&
      own(guard, '强化') === true &&
      own(guard, '残血逃跑') === false &&
      (own(guard, '独立') === true || (restoring && own(guard, '独立') === false)) &&
      own(guard, '守护距离') === 3 &&
      own(guard, '闪避几率') === 0.25 &&
      own(cooldown, '居合斩') === 5 &&
      own(cooldown, '召唤') === 8,
  );
  skillRemaining(guard);
}

function captureGuard(record, guard, restoring = false) {
  requireGuardShape(record, guard, restoring);
  const x = own(guard, 'x'),
    y = own(guard, 'y');
  requireValue(Number.isFinite(own(guard, '当前生命值')) && own(guard, '当前生命值') > 0);
  requireValue(own(requireCell(record, x, y), '关联怪物') === guard);
  requireValue(floorView(record.world, record.floor).monsters.includes(guard));
  const damageMethod = own(record.Guard.prototype, '受伤'),
    baseDamageMethod = own(record.Monster.prototype, '受伤');
  requireValue(typeof damageMethod === 'function' && typeof baseDamageMethod === 'function');
  requireValue(methodAt(guard, record.Guard.prototype, '受伤') === damageMethod);
  return {
    id: 'final-guard',
    guard,
    x,
    y,
    dead: false,
    portal: null,
    portalCreated: false,
    exitState: 'locked',
    damageMethod,
    baseDamageMethod,
    wrapper: null,
    busy: false,
    cooldown: own(guard, '技能冷却'),
    remainingRoot: own(guard, '技能冷却剩余'),
    remaining: skillRemaining(guard),
    resumeRemaining: null,
    preparedHp: own(guard, '当前生命值'),
  };
}

function requireGuard(record, source, duringDamage = false) {
  if (!source.guard) {
    requireValue(source.dead === true, 'SPECIAL_FLOOR_RECEIPT_INVALID');
    return;
  }
  const guard = source.guard;
  requireGuardShape(record, guard);
  requireValue(
    own(record.Guard.prototype, '受伤') === source.damageMethod &&
      own(record.Monster.prototype, '受伤') === source.baseDamageMethod &&
      own(guard, '技能冷却') === source.cooldown &&
      own(guard, '技能冷却剩余') === source.remainingRoot &&
      methodAt(guard, record.Guard.prototype, '受伤') === (source.wrapper ?? source.damageMethod),
  );
  const hp = own(guard, '当前生命值'),
    x = own(guard, 'x'),
    y = own(guard, 'y');
  requireValue(Number.isFinite(hp) && point(x, y, record.size));
  if (source.dead) {
    requireValue(
      hp <= 0 &&
        x === source.x &&
        y === source.y &&
        own(requireCell(record, x, y), '关联怪物') !== guard &&
        !floorView(record.world, record.floor).monsters.includes(guard),
    );
    return;
  }
  if (duringDamage && hp <= 0) {
    requireValue(hp <= 0);
    return;
  }
  requireValue(hp > 0 && own(requireCell(record, x, y), '关联怪物') === guard);
  requireValue(floorView(record.world, record.floor).monsters.includes(guard));
}

function sameRoomShape(value, room) {
  if (!value || typeof value !== 'object') return false;
  return ['名称', 'id', 'x', 'y', 'w', 'h'].every((key) => own(value, key) === own(room, key));
}

function capturePortal(record, portal, library, restoring = false) {
  const Type = library ? record.WarpGate : record.Portal;
  requireValue(Object.getPrototypeOf(portal) === Type.prototype && !getItemOwner(portal));
  const data = own(portal, '自定义数据'),
    x = own(portal, 'x'),
    y = own(portal, 'y');
  requireValue(nativeMap(data));
  requireValue(own(requireCell(record, x, y), '关联物品') === portal);
  if (library) {
    const target = mapGet(data, '目标房间');
    requireValue(target === record.finalRoom || (restoring && sameRoomShape(target, record.finalRoom)));
  } else
    requireValue(
      mapGet(data, '是否随机') === false && mapGet(data, '目标X') === 85 && mapGet(data, '目标Y') === 47,
    );
  const methodName = library ? '使用' : '当被收集',
    method = own(Type.prototype, methodName);
  requireValue(typeof method === 'function' && methodAt(portal, Type.prototype, methodName) === method);
  return {
    ...itemIdentity(portal),
    item: portal,
    data,
    x,
    y,
    library,
    methodName,
    method,
    targetRoom: library ? mapGet(data, '目标房间') : null,
    rebindRoom: library && restoring,
  };
}

function requirePortal(record, source, restoring = false) {
  if (!source) return;
  const Type = source.library ? record.WarpGate : record.Portal;
  requireValue(
    Object.getPrototypeOf(source.item) === Type.prototype &&
      own(source.item, '唯一标识') === source.uid &&
      own(source.item, '自定义数据') === source.data &&
      nativeMap(source.data) &&
      own(source.item, 'x') === source.x &&
      own(source.item, 'y') === source.y &&
      own(Type.prototype, source.methodName) === source.method &&
      methodAt(source.item, Type.prototype, source.methodName) === source.method &&
      own(requireCell(record, source.x, source.y), '关联物品') === source.item &&
      !getItemOwner(source.item),
  );
  requireValue(
    source.library
      ? mapGet(source.data, '目标房间') === source.targetRoom &&
          (source.targetRoom === record.finalRoom ||
            (restoring && sameRoomShape(source.targetRoom, record.finalRoom)))
      : mapGet(source.data, '是否随机') === false &&
          mapGet(source.data, '目标X') === 85 &&
          mapGet(source.data, '目标Y') === 47,
  );
}

function requireFloorCardinality(record) {
  const claims = new Map(
    record.crystals.map((source) => [source.id, { item: source.crystal, x: source.x, y: source.y }]),
  );
  for (const portal of [record.portal, ...record.guards.map((source) => source.portal)])
    if (portal) {
      requireValue(!claims.has(portal.id), 'SPECIAL_FLOOR_SOURCE_ALIAS');
      claims.set(portal.id, { item: portal.item, x: portal.x, y: portal.y });
    }
  let crystals = 0,
    guards = 0;
  for (let y = 0; y < record.size; y++)
    for (let x = 0; x < record.size; x++) {
      const cell = requireCell(record, x, y),
        item = own(cell, '关联物品'),
        monster = own(cell, '关联怪物');
      if (item) {
        const claim = claims.get(String(own(item, '唯一标识')));
        if (claim)
          requireValue(claim.item === item && claim.x === x && claim.y === y, 'SPECIAL_FLOOR_SOURCE_ALIAS');
        if (record.kind === 'library' && Object.getPrototypeOf(item) === record.Crystal.prototype) {
          const source = record.crystals.find((entry) => entry.crystal === item && !entry.destroyed);
          requireValue(source && source.x === x && source.y === y, 'SPECIAL_FLOOR_CRYSTAL_SOURCES_MISSING');
          crystals++;
        }
      }
      if (
        record.kind === 'final' &&
        monster &&
        Object.getPrototypeOf(monster) === record.Guard.prototype &&
        own(monster, '基础生命值') === 200
      ) {
        requireValue(
          record.guards.some(
            (source) =>
              !source.dead && source.guard === monster && own(monster, 'x') === x && own(monster, 'y') === y,
          ),
          'SPECIAL_FLOOR_GUARD_SOURCE_MISSING',
        );
        guards++;
      }
    }
  if (record.kind === 'library')
    requireValue(
      crystals === record.crystals.filter((source) => !source.destroyed).length,
      'SPECIAL_FLOOR_CRYSTAL_SOURCES_MISSING',
    );
  else {
    const view = floorView(record.world, record.floor),
      actual = view.monsters.filter(
        (monster) =>
          Object.getPrototypeOf(monster) === record.Guard.prototype && own(monster, '基础生命值') === 200,
      );
    requireValue(
      guards === record.guards.filter((source) => !source.dead).length && actual.length === guards,
      'SPECIAL_FLOOR_GUARD_SOURCE_MISSING',
    );
    requireValue(
      actual.every((monster) => record.guards.some((source) => !source.dead && source.guard === monster)),
      'SPECIAL_FLOOR_GUARD_SOURCE_MISSING',
    );
  }
}

function requireExitReceipt(source, complete) {
  requireValue(typeof source.portalCreated === 'boolean', 'SPECIAL_FLOOR_RECEIPT_INVALID');
  requireValue(source.portalCreated === Boolean(source.portal), 'SPECIAL_FLOOR_RECEIPT_INVALID');
  requireValue(!source.portalCreated || complete, 'SPECIAL_FLOOR_RECEIPT_INVALID');
  requireValue(
    source.exitState === (source.portalCreated ? 'placed' : complete ? 'pending' : 'locked'),
    'SPECIAL_FLOOR_RECEIPT_INVALID',
  );
}

function requireRecordSources(record) {
  requireValue(rootsCurrent(record), 'SPECIAL_FLOOR_HOST_STALE');
  requireValue(!record.busy && !record.guards.some((source) => source.busy), 'SPECIAL_FLOOR_BUSY');
  requireValue(
    record.kind === 'library'
      ? record.crystals.length === 4 && record.guards.length === 0
      : record.crystals.length === 0 && record.guards.length === 1,
  );
  for (const source of record.crystals) requireCrystal(record, source);
  for (const source of record.guards) {
    requireGuard(record, source);
    requireExitReceipt(source, source.dead);
    requirePortal(record, source.portal);
  }
  if (record.kind === 'library')
    requireExitReceipt(
      record,
      record.crystals.every((source) => source.destroyed),
    );
  else
    requireValue(record.portal === null && record.portalCreated === false && record.exitState === 'locked');
  requirePortal(record, record.portal);
  requireFloorCardinality(record);
}

function currentPendingRecord(runtime, host) {
  const authority = authorities.get(runtime),
    record = authority?.floors.get(runtime?.state?.world?.当前层数);
  if (
    !authority ||
    authority.host !== host ||
    !record ||
    !leaseCurrent(record, record.lease) ||
    record.busy ||
    record.guards[0]?.busy
  )
    return null;
  return (record.kind === 'library' ? record.exitState : record.guards[0]?.exitState) === 'pending'
    ? record
    : null;
}

/** One current leased record lookup; no world scan, source discovery, RNG or cached-floor renewal. */
export function hasPendingWorldSpecialFloorObjectivePortals(runtime, host) {
  return currentPendingRecord(runtime, host) !== null;
}

function prune(authority) {
  for (const [floor, record] of authority.floors) {
    const view = authority.runtime.state.world === record.world && floorView(record.world, floor);
    if (authority.runtime.state !== record.state || !view || view.dungeon !== record.dungeon) {
      record.active = false;
      record.lease = null;
      authority.floors.delete(floor);
    } else requireValue(rootsCurrent(record), 'SPECIAL_FLOOR_HOST_STALE');
  }
}

function notify(record, lease, content, type = '信息', actor = null) {
  requireLease(record, lease);
  const actors = actor ? [actor] : record.authority.directory.list();
  for (const body of actors) {
    requireLease(record, lease);
    requireValue(isWorldActor(record.runtime, body), 'SPECIAL_FLOOR_ACTOR_STALE');
    record.runtime.events?.emit?.('actor:notification', { id: body.id, content, type });
    requireLease(record, lease);
  }
}

/** Actor-free placement follows the original world geometry; no observer pet/body is borrowed. */
function available(record, lease, x, y, considerBodies = false, ignoreMonsters = false) {
  requireLease(record, lease);
  if (!point(x, y, record.size)) return false;
  const cell = requireCell(record, x, y),
    tags = record.data.单元格类型,
    item = own(cell, '关联物品');
  if (![tags.房间, tags.走廊, tags.门].includes(own(cell, '背景类型'))) return false;
  if (item && item.阻碍怪物) return false;
  if (own(cell, '关联怪物') && !ignoreMonsters) return false;
  for (const actor of record.authority.directory.list()) {
    if (considerBodies && actor.position.x === x && actor.position.y === y) return false;
    if (actor.activePets.some((pet) => pet.x === x && pet.y === y && pet.层数 === record.floor)) return false;
  }
  requireLease(record, lease);
  return true;
}

function placementPorts(record, lease) {
  const check = () => requireLease(record, lease),
    selectors = (entries) => Object.fromEntries(Object.entries(entries).map(([key, value]) => [key, value]));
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
    cellTypes: selectors({
      room: record.data.单元格类型.房间,
      corridor: record.data.单元格类型.走廊,
      door: record.data.单元格类型.门,
    }),
    environmentTypes: selectors({ lava: record.data.环境类型.岩浆, water: record.data.环境类型.水 }),
    materials: selectors({ iron: record.data.材质.铁质 }),
    types: selectors({
      rangedPlant: record.types.远射植物,
      guardPlant: record.types.护卫植物,
      monsterSpawner: record.types.刷怪笼,
      switchPulser: record.types.开关脉冲器,
      sensor: record.types.侦测器,
      generator: record.types.发生器,
      immersivePortal: record.types.沉浸式传送门,
    }),
    rules: {
      getPositionAvailable: () => (x, y, bodies, ignore) => available(record, lease, x, y, bodies, ignore),
    },
    presentation: { getDraw: () => check },
    effects: { getScheduleGridEffects: () => check },
    notifications: { getAddLog: () => (content, type) => notify(record, lease, content, type) },
    random() {
      check();
      const value = Reflect.apply(record.game.prng, undefined, []);
      check();
      return value;
    },
  };
}

function libraryRoomBounds(record, room) {
  requireValue(room === record.centerRoom && own(room, '名称') === '中央大厅');
  const x = own(room, 'x'),
    y = own(room, 'y'),
    w = own(room, 'w'),
    h = own(room, 'h');
  requireValue(Number.isSafeInteger(w) && w > 0 && Number.isSafeInteger(h) && h > 0);
  requireValue(point(x, y, record.size) && point(x + w - 1, y + h - 1, record.size));
  return { x, y, w, h };
}

function requireLibraryPortalUnplaced(record, lease, item, bounds, before) {
  requireLease(record, lease);
  requireValue(
    Object.getPrototypeOf(item) === record.WarpGate.prototype &&
      !getItemOwner(item) &&
      typeof before.uid === 'symbol' &&
      nativeMap(before.data) &&
      mapGet(before.data, '目标房间') === record.finalRoom &&
      own(item, '唯一标识') === before.uid &&
      own(item, '自定义数据') === before.data &&
      own(item, 'x') === before.x &&
      own(item, 'y') === before.y &&
      own(item, '颜色索引') === before.color &&
      own(item, '材质') === before.material,
    'SPECIAL_FLOOR_PORTAL_PARTIAL',
  );
  for (let y = bounds.y; y < bounds.y + bounds.h; y++)
    for (let x = bounds.x; x < bounds.x + bounds.w; x++)
      requireValue(own(requireCell(record, x, y), '关联物品') !== item, 'SPECIAL_FLOOR_PORTAL_PARTIAL');
  requireValue(
    nativeArray(record.world.所有计时器) &&
      nativeArray(record.world.所有传送门) &&
      !Array.prototype.includes.call(record.world.所有计时器, item) &&
      !Array.prototype.includes.call(record.world.所有传送门, item),
    'SPECIAL_FLOOR_PORTAL_PARTIAL',
  );
  requireLease(record, lease);
}

function placeLibraryPortalTail(
  record,
  lease,
  placement,
  item,
  bounds,
  placedType,
  disableGlow = false,
  showEffect = false,
  ignoreMonsters = false,
) {
  // Room placement never applied the cell-only iron/water rust roll. Keep that room policy
  // for this same item's deterministic tail, without changing its material, water or RNG.
  const tailPlacement = { ...placement, materials: { ...placement.materials, iron: roomPlacementIron } };
  for (let y = bounds.y; y < bounds.y + bounds.h; y++)
    for (let x = bounds.x; x < bounds.x + bounds.w; x++) {
      requireLease(record, lease);
      const cell = requireCell(record, x, y);
      if (
        !available(record, lease, x, y, false, ignoreMonsters) ||
        own(cell, '关联物品') ||
        own(cell, '环境') === record.environmentTypes.岩浆
      )
        continue;
      const placed = placeItemInCell(tailPlacement, item, x, y, placedType, disableGlow, ignoreMonsters);
      requireLease(record, lease);
      requireValue(typeof placed === 'boolean', 'SPECIAL_FLOOR_PORTAL_PLACEMENT_FAILED');
      if (!placed) continue;
      if (showEffect)
        placement.effects
          .getScheduleGridEffects()
          .call(undefined, [{ x, y }], item.颜色表[item.颜色索引].slice(1));
      requireLease(record, lease);
      return true;
    }
  return false;
}

function createLibraryPortal(record, lease, { space } = {}) {
  requireLease(record, lease);
  requireValue(record.crystals.length === 4 && record.crystals.every((source) => source.destroyed));
  requireExitReceipt(record, true);
  if (record.exitState === 'placed') return false;
  // Initial completion also records the exact space before the original 20 random attempts.
  // The enclosing FIFO's tail must not immediately reroll an unchanged failed placement.
  record.lastSpace = space === undefined ? captureWorldExitRetrySpace(record.runtime) : space;
  requireLease(record, lease);
  const placement = placementPorts(record, lease);
  let created = null,
    attempted = false;
  const ports = {
    world: { 地牢: record.dungeon, 房间列表: record.rooms },
    constructors: { portal: record.WarpGate },
    cellTypes: { item: record.data.单元格类型.物品 },
    placement: {
      placeItemInRoom(item, room, ...args) {
        requireLease(record, lease);
        requireValue(room === record.centerRoom && !created && !attempted);
        attempted = true;
        const bounds = libraryRoomBounds(record, room),
          before = {
            uid: own(item, '唯一标识'),
            data: own(item, '自定义数据'),
            x: own(item, 'x'),
            y: own(item, 'y'),
            color: own(item, '颜色索引'),
            material: own(item, '材质'),
          };
        let placed = placeItemInRoom(placement, item, room, ...args);
        requireLease(record, lease);
        requireValue(typeof placed === 'boolean', 'SPECIAL_FLOOR_PORTAL_PLACEMENT_FAILED');
        if (!placed) {
          requireLibraryPortalUnplaced(record, lease, item, bounds, before);
          placed = placeLibraryPortalTail(record, lease, placement, item, bounds, ...args);
        }
        if (!placed) {
          requireLibraryPortalUnplaced(record, lease, item, bounds, before);
          return false;
        }
        created = capturePortal(record, item, true);
        record.portal = created;
        record.portalCreated = true;
        record.exitState = 'placed';
        return placed;
      },
    },
    notifications: {
      show: (content, type) => {
        if (created) notify(record, lease, content, type);
      },
    },
  };
  generateWizardFinalPortal(ports);
  requireLease(record, lease);
  requireValue(attempted, 'SPECIAL_FLOOR_PORTAL_MISSING');
  if (!created) return false;
  requireValue(record.portal === created, 'SPECIAL_FLOOR_PORTAL_MISSING');
  markLocalIlluminationStale(record.runtime);
  return true;
}

function createGuardPortal(record, source, lease, actor, { space, retry = false } = {}) {
  requireLease(record, lease);
  requireValue(source.dead === true);
  requireExitReceipt(source, true);
  if (source.exitState === 'placed') return false;
  record.lastSpace = space === undefined ? captureWorldExitRetrySpace(record.runtime) : space;
  requireLease(record, lease);
  let created = null;
  const placement = placementPorts(record, lease),
    ports = {
      constructors: { portal: record.Portal },
      placement: {
        isPositionAvailable(x, y) {
          // The old generator accepted a nonblocking loot cell then ignored a failed
          // placement. A native goal needs a genuinely empty candidate, not a lost portal.
          return available(record, lease, x, y) && !own(requireCell(record, x, y), '关联物品');
        },
        placeItemInCell(item, x, y) {
          requireLease(record, lease);
          const placed = placeItemInCell(placement, item, x, y, record.data.单元格类型.物品);
          requireLease(record, lease);
          requireValue(typeof placed === 'boolean', 'SPECIAL_FLOOR_PORTAL_PLACEMENT_FAILED');
          if (!placed) return false;
          requireValue(!created, 'SPECIAL_FLOOR_PORTAL_MISSING');
          created = capturePortal(record, item, false);
          source.portal = created;
          source.portalCreated = true;
          source.exitState = 'placed';
          return placed;
        },
      },
      notifications: {
        show(content, type) {
          // The original generator ignores the placement return and may report success.
          // Only the actual cell receipt authorizes that message; failed retries are silent.
          if (type === '成功' ? created : !retry) notify(record, lease, content, type);
        },
      },
      onPortalPlacementFailure(selected, x, y) {
        requireLease(record, lease);
        if (retry) return;
        // Environmental deaths have no player permission. Only this synchronous,
        // credited real attacker may receive the original blocked-portal fallback.
        if (!selected || selected !== actor || !isWorldActor(record.runtime, selected)) return;
        if (!(selected.attributes.当前生命值 > 0) || !available(record, lease, x, y)) return;
        if (
          record.authority.directory
            .list()
            .some((body) => body !== selected && body.position.x === x && body.position.y === y)
        )
          return;
        Object.assign(selected.position, { x, y });
        markLocalIlluminationStale(record.runtime);
      },
    };
  generateFinalBossPortal(ports, actor, source.x, source.y);
  requireLease(record, lease);
  if (created) markLocalIlluminationStale(record.runtime);
  return Boolean(created);
}

/** A real queue mutation supplies an opaque exact-space token. No task/timer is scheduled here,
 * no body permission is retained, and unchanged space cannot consume RNG or create another item.
 */
export function retryWorldSpecialFloorObjectivePortals(runtime, host, { space } = {}) {
  const record = currentPendingRecord(runtime, host);
  if (!record) return { attempted: false, placed: false, pending: false };
  if (space == null || (typeof space !== 'object' && typeof space !== 'symbol') || record.lastSpace === space)
    return { attempted: false, placed: false, pending: true };
  requireRecordSources(record);
  const lease = record.lease;
  record.busy = {};
  record.lastSpace = space;
  try {
    const placed =
      record.kind === 'library'
        ? createLibraryPortal(record, lease, { space })
        : createGuardPortal(record, record.guards[0], lease, null, { space, retry: true });
    requireLease(record, lease);
    return { attempted: true, placed, pending: !placed };
  } catch (error) {
    record.invalid = true;
    throw error;
  } finally {
    record.busy = null;
  }
}

function armGuard(record, source, lease) {
  if (source.dead) return;
  requireGuard(record, source);
  const { runtime } = record,
    guard = source.guard;
  const wrapper = function nativeRoyalGuardDamage(amount, damageSource = null) {
    // Renewal installs a new wrapper. Holding an older function never revives its old epoch.
    if (this !== guard || source.wrapper !== wrapper || !leaseCurrent(record, lease) || source.dead) return;
    requireValue(!source.busy && !record.busy, 'SPECIAL_FLOOR_BUSY');
    requireGuard(record, source);
    const actor = getWorldActorMonsterDamageCredit(runtime, guard, damageSource),
      external = getWorldActorMonsterDamageCheck(runtime, guard, damageSource);
    const check = () => {
      external?.();
      requireLease(record, lease);
      requireGuard(record, source, true);
    };
    source.busy = true;
    try {
      const args = [amount, damageSource],
        result = actor
          ? invokeWorldActorMonsterDamage(runtime, actor, guard, source.damageMethod, args, check)
          : invokeGuardedMonsterDamage(runtime, guard, source.damageMethod, args, check);
      check();
      if (own(guard, '当前生命值') <= 0) {
        requireValue(
          own(requireCell(record, own(guard, 'x'), own(guard, 'y')), '关联怪物') !== guard &&
            !floorView(record.world, record.floor).monsters.includes(guard),
          'SPECIAL_FLOOR_GUARD_DEATH_INVALID',
        );
        source.dead = true;
        source.exitState = 'pending';
        record.lastSpace = null;
        source.x = own(guard, 'x');
        source.y = own(guard, 'y');
        source.remaining = skillRemaining(guard);
        createGuardPortal(record, source, lease, actor);
      }
      return result;
    } catch (error) {
      record.invalid = true;
      throw error;
    } finally {
      source.busy = false;
    }
  };
  source.wrapper = wrapper;
  Object.defineProperty(guard, '受伤', {
    value: wrapper,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}

function renew(record) {
  requireRecordSources(record);
  const lease = { epoch: getWorldFloorEpoch(record.runtime) };
  if (record.lease?.epoch !== lease.epoch) record.lastSpace = null;
  record.lease = lease;
  requireLease(record, lease);
  for (const source of record.guards) armGuard(record, source, lease);
  return { armed: true, floor: record.floor, kind: record.kind };
}

export function prepareSpecialFloorRespawn(runtime, host) {
  const authority = authorities.get(runtime);
  requireValue(authority?.host === host && authorityCurrent(authority), 'SPECIAL_FLOOR_HOST_STALE');
  const record = authority.floors.get(runtime.state.world.当前层数);
  if (!record) return null;
  requireRecordSources(record);
  return () => {
    requireValue(authority.floors.get(runtime.state.world.当前层数) === record, 'SPECIAL_FLOOR_HOST_STALE');
    renew(record);
  };
}

/** Fresh named generators nominate real sources; a cached arrival only renews already proven ones. */
export function armWorldSpecialFloorObjectives(runtime, host, { kind, guards = [] } = {}) {
  const authority = authorities.get(runtime);
  requireValue(
    authority && authority.host === host && authorityCurrent(authority),
    'SPECIAL_FLOOR_HOST_STALE',
  );
  prune(authority);
  const floor = runtime.state.world.当前层数;
  let record = authority.floors.get(floor);
  if (record) {
    requireValue(!kind || kind === record.kind);
    return renew(record);
  }
  if (!kind) return { armed: false };
  record = createRecord(authority, floor, kind);
  if (kind === 'library') {
    requireValue(nativeArray(guards) && guards.length === 0);
    for (const row of record.dungeon)
      for (const cell of row) {
        requireValue(cell instanceof record.Cell && Object.getPrototypeOf(cell) === record.Cell.prototype);
        const item = own(cell, '关联物品');
        if (item && Object.getPrototypeOf(item) === record.Crystal.prototype)
          record.crystals.push(captureCrystal(record, item));
      }
    requireValue(
      record.crystals.length === 4 &&
        new Set(record.crystals.map((source) => source.crystalId)).size === 4 &&
        new Set(record.crystals.map((source) => source.id)).size === 4,
      'SPECIAL_FLOOR_CRYSTAL_SOURCES_MISSING',
    );
  } else {
    requireValue(nativeArray(guards) && guards.length === 1, 'SPECIAL_FLOOR_GUARD_SOURCE_MISSING');
    record.guards.push(captureGuard(record, guards[0]));
  }
  authority.floors.set(floor, record);
  return renew(record);
}

/** The actual interacting body, not the body which generated the library, destroys a crystal. */
export function interactNativeMagicCrystal(runtime, actor, crystal) {
  const authority = authorities.get(runtime),
    record = authority?.floors.get(runtime.state.world.当前层数),
    source = record?.crystals.find((entry) => entry.crystal === crystal),
    lease = record?.lease;
  if (
    !source ||
    source.destroyed ||
    record.kind !== 'library' ||
    !leaseCurrent(record, lease) ||
    !isWorldActor(runtime, actor) ||
    !(actor.attributes.当前生命值 > 0) ||
    actor.attributes.允许移动 !== 0 ||
    Math.abs(actor.position.x - source.x) + Math.abs(actor.position.y - source.y) > 1
  )
    return false;
  requireValue(!record.busy && !record.guards.some((entry) => entry.busy), 'SPECIAL_FLOOR_BUSY');
  requireCrystal(record, source);
  const operation = {},
    position = actor.position,
    attributes = actor.attributes,
    origin = { x: position.x, y: position.y },
    check = (selected = actor) => {
      requireLease(record, lease);
      requireValue(
        selected === actor &&
          record.busy === operation &&
          isWorldActor(runtime, actor) &&
          actor.position === position &&
          actor.attributes === attributes &&
          position.x === origin.x &&
          position.y === origin.y &&
          attributes.当前生命值 > 0 &&
          attributes.允许移动 === 0,
        'SPECIAL_FLOOR_ACTOR_STALE',
      );
      requireCrystal(record, source, true);
    };
  record.busy = operation;
  const ports = {
    assertActor: check,
    world: {
      get rooms() {
        check();
        return record.rooms;
      },
      get monsters() {
        check();
        return record.world.所有怪物;
      },
      get dungeon() {
        check();
        return record.dungeon;
      },
    },
    data: { itemCellType: record.data.单元格类型.物品 },
    effects: {
      notify(selected, content, type) {
        check(selected);
        notify(record, lease, content, type, actor);
        check();
      },
      draw(selected) {
        check(selected);
        markLocalIlluminationStale(runtime);
        check();
      },
    },
    objectives: {
      checkCrystalObjective(selected) {
        check(selected);
        requireValue(
          mapGet(source.data, '已摧毁') === true && own(source.cell, '关联物品') !== crystal,
          'SPECIAL_FLOOR_CRYSTAL_DESTRUCTION_INVALID',
        );
        source.destroyed = true;
        for (const entry of record.crystals) requireCrystal(record, entry);
        if (record.crystals.every((entry) => entry.destroyed)) {
          record.exitState = 'pending';
          record.lastSpace = null;
          createLibraryPortal(record, lease);
        }
        check();
      },
    },
  };
  try {
    const result = interactWithMagicCrystal(actor, crystal, ports);
    check();
    requireValue(result !== true || source.destroyed, 'SPECIAL_FLOOR_CRYSTAL_RECEIPT_MISSING');
    return result;
  } catch (error) {
    record.invalid = true;
    throw error;
  } finally {
    record.busy = null;
  }
}

/** Shape validation is pure. The trusted reader additionally proves IDs against its serialized graph. */
export function validateWorldSpecialFloorObjectiveSnapshot(saved) {
  readSpecialFloorObjectiveState(saved);
  return true;
}

export function snapshotWorldSpecialFloorObjectives(runtime) {
  const authority = authorities.get(runtime);
  if (!authority) return readSpecialFloorObjectiveState({ version: 2, floors: [] });
  requireValue(authorityCurrent(authority), 'SPECIAL_FLOOR_HOST_STALE');
  prune(authority);
  const floors = [];
  for (const record of authority.floors.values()) {
    requireRecordSources(record);
    const monsters = floorView(record.world, record.floor).monsters;
    floors.push({
      floor: record.floor,
      crystals: record.crystals.map((source) => ({
        id: source.id,
        x: source.x,
        y: source.y,
        crystalId: source.crystalId,
        destroyed: source.destroyed,
      })),
      guards: record.guards.map((source) => ({
        id: source.id,
        index: source.dead ? null : monsters.indexOf(source.guard),
        x: source.dead ? source.x : own(source.guard, 'x'),
        y: source.dead ? source.y : own(source.guard, 'y'),
        dead: source.dead,
        portalId: source.portal?.id ?? null,
        portalCreated: source.portalCreated,
        skillRemaining: source.guard ? skillRemaining(source.guard) : { ...source.remaining },
        exitState: source.exitState,
      })),
      portalId: record.portal?.id ?? null,
      portalCreated: record.portalCreated,
      ...(record.kind === 'library' ? { exitState: record.exitState } : {}),
    });
  }
  return readSpecialFloorObjectiveState({ version: 2, floors });
}

function findItem(record, id) {
  let found = null;
  for (const row of record.dungeon)
    for (const cell of row) {
      const item = own(cell, '关联物品');
      if (!item) continue;
      const uid = own(item, '唯一标识');
      if (String(uid) !== id) continue;
      requireValue(!found || found === item, 'SPECIAL_FLOOR_CHECKPOINT_ALIAS');
      requireValue(!found, 'SPECIAL_FLOOR_CHECKPOINT_ALIAS');
      found = item;
    }
  return found;
}

/** Prepare all live graph bindings without wrapping methods, moving bodies, drawing or using RNG. */
export function prepareWorldSpecialFloorObjectivesRestore(runtime, host, saved) {
  const authority = authorities.get(runtime);
  requireValue(
    authority && authority.host === host && authorityCurrent(authority),
    'SPECIAL_FLOOR_HOST_STALE',
  );
  requireValue(authority.floors.size === 0, 'SPECIAL_FLOOR_CHECKPOINT_NOT_FRESH');
  const normalized = readSpecialFloorObjectiveState(saved);
  const records = [];
  for (const entry of normalized.floors) {
    const record = createRecord(authority, entry.floor, entry.floor === 10 ? 'library' : 'final');
    if (record.kind === 'library') record.exitState = entry.exitState;
    for (const data of entry.crystals) {
      requireValue(point(data.x, data.y, record.size), 'SPECIAL_FLOOR_CHECKPOINT_SOURCE');
      const item = findItem(record, data.id);
      if (data.destroyed) {
        requireValue(!item, 'SPECIAL_FLOOR_CHECKPOINT_DEAD_SOURCE');
        record.crystals.push({ ...data, crystal: null, data: null, rooms: null, cell: null });
      } else {
        requireValue(item, 'SPECIAL_FLOOR_CHECKPOINT_SOURCE');
        const source = captureCrystal(record, item, data.crystalId);
        requireValue(
          source.id === data.id && source.x === data.x && source.y === data.y,
          'SPECIAL_FLOOR_CHECKPOINT_SOURCE',
        );
        record.crystals.push(source);
      }
    }
    for (const data of entry.guards) {
      requireValue(point(data.x, data.y, record.size), 'SPECIAL_FLOOR_CHECKPOINT_SOURCE');
      let source;
      if (data.dead) {
        requireValue(
          !floorView(record.world, record.floor).monsters.some(
            (monster) =>
              Object.getPrototypeOf(monster) === record.Guard.prototype && own(monster, '基础生命值') === 200,
          ),
          'SPECIAL_FLOOR_CHECKPOINT_DEAD_SOURCE',
        );
        source = {
          ...data,
          guard: null,
          portal: null,
          remaining: { ...data.skillRemaining },
          wrapper: null,
          busy: false,
        };
      } else {
        const guard = floorView(record.world, record.floor).monsters[data.index];
        requireValue(guard, 'SPECIAL_FLOOR_CHECKPOINT_SOURCE');
        source = captureGuard(record, guard, true);
        requireValue(source.x === data.x && source.y === data.y, 'SPECIAL_FLOOR_CHECKPOINT_SOURCE');
        source.resumeRemaining = { ...data.skillRemaining };
      }
      source.exitState = data.exitState;
      if (data.portalCreated) {
        const portal = findItem(record, data.portalId);
        requireValue(portal, 'SPECIAL_FLOOR_CHECKPOINT_SOURCE');
        source.portal = capturePortal(record, portal, false, true);
        source.portalCreated = true;
      }
      record.guards.push(source);
    }
    if (entry.portalCreated) {
      const portal = findItem(record, entry.portalId);
      requireValue(portal, 'SPECIAL_FLOOR_CHECKPOINT_SOURCE');
      record.portal = capturePortal(record, portal, true, true);
      record.portalCreated = true;
    }
    records.push(record);
  }
  const token = Object.freeze({});
  restoreTokens.set(token, {
    authority,
    runtime,
    host,
    records,
    epoch: getWorldFloorEpoch(runtime),
    floor: runtime.state.world.当前层数,
    dungeon: runtime.state.world.地牢,
  });
  return token;
}

/** Cold restore imports thin dead receipts and binds only actual living native sources. */
export function restoreWorldSpecialFloorObjectives(runtime, host, token) {
  const prepared = restoreTokens.get(token);
  restoreTokens.delete(token);
  requireValue(
    prepared && prepared.runtime === runtime && prepared.host === host,
    'SPECIAL_FLOOR_CHECKPOINT_TOKEN',
  );
  const { authority, records } = prepared;
  requireValue(
    authorityCurrent(authority) &&
      authority.floors.size === 0 &&
      getWorldFloorEpoch(runtime) === prepared.epoch &&
      runtime.state.world.当前层数 === prepared.floor &&
      runtime.state.world.地牢 === prepared.dungeon,
    'SPECIAL_FLOOR_CHECKPOINT_NOT_FRESH',
  );
  // Check every prepared floor before the first descriptor or data-map write.
  for (const record of records) {
    requireValue(rootsCurrent(record), 'SPECIAL_FLOOR_CHECKPOINT_STALE');
    for (const source of record.crystals) requireCrystal(record, source);
    for (const source of record.guards)
      if (source.guard) {
        requireGuardShape(record, source.guard, true);
        requireValue(
          methodAt(source.guard, record.Guard.prototype, '受伤') === source.damageMethod,
          'SPECIAL_FLOOR_CHECKPOINT_STALE',
        );
        requireValue(
          own(source.guard, 'x') === source.x &&
            own(source.guard, 'y') === source.y &&
            own(source.guard, '当前生命值') === source.preparedHp &&
            own(source.guard, '技能冷却') === source.cooldown &&
            own(source.guard, '技能冷却剩余') === source.remainingRoot &&
            floorView(record.world, record.floor).monsters.includes(source.guard),
          'SPECIAL_FLOOR_CHECKPOINT_STALE',
        );
        requireValue(
          own(requireCell(record, source.x, source.y), '关联怪物') === source.guard,
          'SPECIAL_FLOOR_CHECKPOINT_STALE',
        );
      }
    if (record.portal) requirePortal(record, record.portal, true);
    for (const source of record.guards) {
      requireExitReceipt(source, source.dead);
      if (source.portal) requirePortal(record, source.portal);
    }
    if (record.kind === 'library')
      requireExitReceipt(
        record,
        record.crystals.every((source) => source.destroyed),
      );
    else
      requireValue(record.portal === null && record.portalCreated === false && record.exitState === 'locked');
    requireFloorCardinality(record);
  }
  for (const record of records) {
    if (record.portal?.rebindRoom) {
      mapSet(record.portal.data, '目标房间', record.finalRoom);
      record.portal.targetRoom = record.finalRoom;
      record.portal.rebindRoom = false;
    }
    for (const source of record.guards)
      if (source.guard) {
        source.guard.独立 = true;
        if (source.resumeRemaining) {
          const remaining = own(source.guard, '技能冷却剩余');
          remaining.居合斩 = source.resumeRemaining.slash;
          remaining.召唤 = source.resumeRemaining.summon;
          source.resumeRemaining = null;
        }
      }
    authority.floors.set(record.floor, record);
    // Cached living sources are wrapped as well, but their inactive-floor lease
    // cannot execute. Arrival rotates it instead of reviving a captured old method.
    const inactiveLease = { epoch: prepared.epoch };
    record.lease = inactiveLease;
    for (const source of record.guards) armGuard(record, source, inactiveLease);
  }
  const current = authority.floors.get(runtime.state.world.当前层数);
  if (current) renew(current);
  return true;
}
