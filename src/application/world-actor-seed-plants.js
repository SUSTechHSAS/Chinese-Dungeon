import { ActorDirectory } from '../core/player-directory.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { getItemOwner } from '../features/items/ownership.js';
import {
  renewNativeSeedPlantProjectileContext,
  restoreNativeSeedPlantProjectileStatus,
} from './world-actor-projectiles.js';
import { createChargedWandMonsterEffects } from './charged-wand-monsters.js';
import { getWorldActorNavigation } from './world-actor-targeting.js';
import { getPlantWorldPorts } from './plants.js';
import { createWorldEntityRelocation } from './world-entity-relocation.js';
import { updateGuardPlant, updateRangedPlant } from '../features/plants/lifecycle.js';
import { updateThornBush } from '../features/items/thorn.js';
import { shouldTickWorldSurvivalSource, getWorldSurvivalCompoundBackups } from './world-survival-stone.js';
import { getWorldFloorEpoch, onWorldFloorEpochChange } from './world-floor-lifetime.js';
import { getLocalStatusEffectPorts } from './player-status-effect.js';
import {
  getStatusContext,
  isActorStatusActive,
  retireActorStatusEffect,
} from '../features/player/actor-status-effect.js';
import { resolveSurvivalCompoundRef } from './world-survival-compounds.js';

// A planted source is independent of the seed that paid for it. These weak records cannot be
// copied through item/save fields, rebound after retirement, or borrowed by another runtime.
const records = new WeakMap();
const states = new WeakMap();
const localPlantDomains = new WeakMap();
const restorePlans = new WeakMap();
const projectileProofs = new WeakMap();
const kinds = ['护卫植物', '远射植物', '荆棘丛'];
const mapGet = Map.prototype.get;
const mapSet = Map.prototype.set;
const mapHas = Map.prototype.has;
const mapIterator = Map.prototype[Symbol.iterator];
const arraySplice = Array.prototype.splice;
const arrayFilter = Array.prototype.filter;

function stateFor(runtime) {
  let state = states.get(runtime);
  if (!state) {
    state = {
      active: new Set(),
      births: new Set(),
      busy: 0,
      advancing: 0,
      disposed: false,
      directories: new Map(),
    };
    states.set(runtime, state);
    const arrived = runtime.events?.on?.('team:arrived', () => prepareNativeSeedPlants(runtime));
    const floorChanged = onWorldFloorEpochChange(runtime, () => {
      for (const control of state.active) control.invalidate();
    });
    runtime.onDispose?.(() => {
      state.disposed = true;
      try {
        cancelNativeSeedPlants(runtime);
      } finally {
        arrived?.();
        floorChanged();
        for (const birth of state.births) {
          birth.open = false;
          birth.entries.clear();
          birth.origins.clear();
          birth.restoredOrigins.clear();
          birth.targets.clear();
        }
        state.births.clear();
        for (const off of state.directories.values()) off();
        state.directories.clear();
      }
    });
  }
  const directory = runtime.players;
  if (directory instanceof ActorDirectory && !state.directories.has(directory))
    state.directories.set(
      directory,
      directory.onRemove((actor) => cancelNativeSeedPlants(runtime, actor)),
    );
  return state;
}

function recordFor(runtime, plant) {
  const entry = records.get(plant);
  if (entry && entry.runtime !== runtime) throw new TypeError('Seed plant belongs to another runtime');
  return entry?.record ?? null;
}

function tombstone(plant, actor = null) {
  const expired = new TypeError('Seed plant draft has been retired');
  const noOperation = () => false;
  return Object.freeze({
    actor,
    plant,
    context: null,
    current: noOperation,
    check() {
      throw expired;
    },
    finish: noOperation,
    commit: noOperation,
    update: noOperation,
    run: noOperation,
    relocate: noOperation,
    committed: false,
    retired: true,
  });
}

function nativePlant(runtime, plant) {
  for (const kind of kinds) {
    const prototype = runtime.types[kind]?.prototype;
    if (!prototype || Object.getPrototypeOf(plant) !== prototype) continue;
    const methods = new Map();
    for (
      let cursor = prototype;
      cursor && cursor !== Object.prototype;
      cursor = Object.getPrototypeOf(cursor)
    )
      for (const key of Reflect.ownKeys(cursor)) {
        const descriptor = Object.getOwnPropertyDescriptor(cursor, key);
        if (key !== 'constructor' && typeof descriptor.value === 'function' && !methods.has(key))
          methods.set(key, descriptor.value);
      }
    if ([...methods].every(([key, method]) => plant[key] === method)) return { kind, prototype, methods };
  }
  return null;
}

function nativeData(data) {
  if (
    !(data instanceof Map) ||
    Object.getPrototypeOf(data) !== Map.prototype ||
    data.get !== mapGet ||
    data.set !== mapSet ||
    data.has !== mapHas ||
    data[Symbol.iterator] !== mapIterator ||
    Object.hasOwn(data, 'size')
  )
    return false;
  try {
    mapHas.call(data, '倒计时');
    return true;
  } catch {
    return false;
  }
}

function validData(data, kind) {
  if (!nativeData(data) || !Number.isSafeInteger(mapGet.call(data, '倒计时'))) return false;
  for (const [, value] of data) if (typeof value === 'number' && !Number.isFinite(value)) return false;
  const integer = (key) => Number.isSafeInteger(mapGet.call(data, key)) && mapGet.call(data, key) >= 0;
  const nonnegative = (key) => Number.isFinite(mapGet.call(data, key)) && mapGet.call(data, key) >= 0;
  if (kind === '荆棘丛') {
    const chance = mapGet.call(data, '减速概率');
    return (
      integer('爆炸时间') &&
      nonnegative('伤害') &&
      integer('减速回合') &&
      Number.isFinite(chance) &&
      chance >= 0 &&
      chance <= 1
    );
  }
  return (
    mapGet.call(data, '倒计时') === -1 &&
    mapGet.call(data, '爆炸时间') === -1 &&
    nonnegative('攻击力') &&
    Number.isFinite(mapGet.call(data, '耐久')) &&
    nonnegative('原耐久') &&
    integer('冷却') &&
    integer('冷却剩余') &&
    (kind !== '远射植物' || integer('攻击范围'))
  );
}

function occurrences(timers, plant) {
  if (!Array.isArray(timers) || Object.getPrototypeOf(timers) !== Array.prototype) return -1;
  let count = 0;
  for (let index = 0; index < timers.length; index++) if (timers[index] === plant) count++;
  return count;
}

/** The local execution domain is deliberately the same narrow status domain as planting. */
export function getNativeSeedPlantLocalDomains(runtime) {
  let domains = localPlantDomains.get(runtime);
  if (!domains) {
    domains = { weapon: { status: getLocalStatusEffectPorts(runtime) } };
    localPlantDomains.set(runtime, domains);
  }
  return domains;
}

function nativeStatuses(statuses) {
  const prototype = Object.getPrototypeOf(statuses ?? {});
  if (prototype === WeakMap.prototype)
    return (
      statuses.get === WeakMap.prototype.get &&
      statuses.set === WeakMap.prototype.set &&
      statuses.delete === WeakMap.prototype.delete
    );
  return (
    prototype === Map.prototype &&
    statuses.get === mapGet &&
    statuses.set === mapSet &&
    statuses.delete === Map.prototype.delete
  );
}

function stashedPlantReceipt(runtime, plant, { world, game, dungeon, floor, x, y, cell }) {
  if (
    world !== runtime.state.world ||
    game !== runtime.state.game ||
    world.当前层数 !== floor ||
    world.地牢 !== dungeon ||
    game.生存挑战激活 !== true ||
    shouldTickWorldSurvivalSource(runtime, plant) !== false ||
    dungeon[y]?.[x] !== cell ||
    cell.关联物品 !== null ||
    cell.关联怪物 !== null ||
    cell.类型 !== runtime.data.单元格类型.墙壁 ||
    cell.背景类型 !== runtime.data.单元格类型.墙壁 ||
    occurrences(world.所有计时器, plant) !== 1
  )
    return null;
  const ring = game.生存挑战备份单元格,
    extra = getWorldSurvivalCompoundBackups(game);
  if (!Array.isArray(ring) || !Array.isArray(extra)) return null;
  let receipt = null;
  for (const list of [ring, extra])
    for (const backup of list)
      if (backup?.关联物品 === plant) {
        if (receipt || backup.x !== x || backup.y !== y || backup.标识 !== cell.标识) return null;
        receipt = { backup, list };
      }
  return receipt;
}

function withProjectileProof(runtime, actor, plant, kind, lease, check, operation, status = null) {
  const token = Object.freeze({});
  projectileProofs.set(token, { runtime, actor, plant, kind, lease, check, status });
  try {
    check();
    return operation(token);
  } finally {
    projectileProofs.delete(token);
  }
}

/** Only the manager's synchronous pending proof can authorize the narrow projectile bridge. */
export function getNativeSeedPlantProjectileLease(runtime, actor, plant, token, kind, status = null) {
  const proof = projectileProofs.get(token);
  if (
    !proof ||
    proof.runtime !== runtime ||
    proof.actor !== actor ||
    proof.plant !== plant ||
    proof.kind !== kind ||
    (kind === 'status' &&
      (!status ||
        !proof.status ||
        ['context', 'target', 'record', 'previous'].some((key) => status[key] !== proof.status[key])))
  )
    throw new TypeError('Seed projectile requires its actual private manager proof');
  proof.check();
  return proof.lease;
}

/** Includes retired drafts and deployed tombstones. Never renews or takes a local fallback. */
export function getNativeSeedPlant(runtime, plant) {
  return recordFor(runtime, plant);
}

export function discardNativeSeedPlant(runtime, plant) {
  const record = recordFor(runtime, plant);
  if (record) return record.finish();
  if (!plant || typeof plant !== 'object') return false;
  records.set(plant, { runtime, record: tombstone(plant) });
  return true;
}

export function cancelNativeSeedPlants(runtime, actor) {
  const errors = [];
  for (const control of [...(states.get(runtime)?.active ?? [])])
    if (!actor || control.actor === actor) {
      try {
        control.finish();
      } catch (error) {
        errors.push(error);
      }
    }
  if (errors.length) throw errors[0];
}

export function prepareNativeSeedPlants(runtime) {
  for (const control of [...(states.get(runtime)?.active ?? [])]) control.prepare();
}

export function hasNativeSeedPlants(runtime) {
  return (states.get(runtime)?.active.size ?? 0) > 0;
}

export function isNativeSeedPlantBusy(runtime) {
  const state = states.get(runtime);
  return (state?.busy ?? 0) > 0 || (state?.births.size ?? 0) > 0;
}

/** Projection only: never sweep, relocate, renew, append a timer, or replay planting here. */
export function snapshotNativeSeedPlants(runtime) {
  const state = states.get(runtime);
  if (isNativeSeedPlantBusy(runtime) || state?.disposed || runtime.disposed)
    throw new TypeError('Native seed plant graph is not checkpointable during a transaction');
  const plants = [],
    sources = [],
    statusOrigins = [],
    ids = new Set(),
    targets = new Set();
  for (const control of state?.active ?? []) {
    const { row, origins } = control.snapshot();
    if (ids.has(row.id)) throw new TypeError('Checkpoint seed source UID is not unique');
    ids.add(row.id);
    plants.push(row);
    sources.push(control.plant);
    for (const origin of origins) {
      if (targets.has(origin.target)) throw new TypeError('Checkpoint thorn status origin is duplicated');
      targets.add(origin.target);
      statusOrigins.push({ ...origin });
    }
  }
  return { data: { version: 1, plants, statusOrigins: [] }, sources, statusOrigins };
}

function plainRecord(value, keys) {
  if (!value || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return false;
  const descriptors = Object.getOwnPropertyDescriptors(value);
  return (
    Reflect.ownKeys(descriptors).length === keys.length &&
    keys.every((key) => Object.hasOwn(descriptors[key] ?? {}, 'value'))
  );
}

function restoredPlantRoots(runtime, row, plant) {
  const world = runtime.state.world,
    floors = world.所有地牢层,
    cached = floors instanceof Map ? mapGet.call(floors, row.floor) : null;
  const current = world.当前层数 === row.floor;
  const dungeon = current ? world.地牢 : cached?.地牢数组,
    size = current ? world.地牢大小 : dungeon?.length,
    timers = current ? world.所有计时器 : cached?.所有计时器,
    roomMap = current ? world.房间地图 : cached?.房间地图,
    statuses = current ? world.怪物状态表 : (cached?.怪物状态表 ?? world.怪物状态表),
    animations = current ? world.怪物动画状态 : (cached?.怪物动画状态 ?? world.怪物动画状态),
    cell = dungeon?.[row.y]?.[row.x];
  const source = nativePlant(runtime, plant);
  if (
    !source ||
    source.kind !== row.kind ||
    plant.唯一标识 == null ||
    String(plant.唯一标识) !== row.id ||
    plant.x !== row.x ||
    plant.y !== row.y ||
    !validData(plant.自定义数据, source.kind) ||
    plant.能否拾起 !== false ||
    plant.是否正常物品 !== false ||
    (source.kind === '荆棘丛' && typeof plant.发挥效果 !== 'boolean') ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    !Array.isArray(dungeon) ||
    dungeon.length !== size ||
    row.x < 0 ||
    row.y < 0 ||
    row.x >= size ||
    row.y >= size ||
    !cell ||
    occurrences(timers, plant) !== 1 ||
    !nativeStatuses(statuses) ||
    (row.phase === 'paused'
      ? current ||
        !cached ||
        cached.地牢数组 !== dungeon ||
        cached.房间地图 !== roomMap ||
        cached.所有计时器 !== timers ||
        cell.关联物品 !== plant
      : !current || (cached && cached.地牢数组 !== dungeon)) ||
    (row.phase === 'active' &&
      (cell.关联物品 !== plant || shouldTickWorldSurvivalSource(runtime, plant) === false)) ||
    (row.phase === 'stashed' &&
      !stashedPlantReceipt(runtime, plant, {
        world,
        game: runtime.state.game,
        dungeon,
        floor: row.floor,
        x: row.x,
        y: row.y,
        cell,
      }))
  )
    throw new TypeError('Restored seed source has no actual native floor/cell/timer graph');
  return { dungeon, size, timers, roomMap, statuses, animations, floor: row.floor, phase: row.phase };
}

/** Trusted checkpoint birth. Already-decoded native items are never constructed or placed again.
 * Gameplay is closed until every source/null-origin status has been assembled and committed.
 */
export function prepareRestoredNativeSeedPlants(runtime, input, { actors, items } = {}) {
  if (
    !plainRecord(input, ['version', 'plants', 'statusOrigins']) ||
    input.version !== 1 ||
    !Array.isArray(input.plants) ||
    !Array.isArray(input.statusOrigins) ||
    !(actors instanceof Map) ||
    !(items instanceof Map) ||
    runtime.disposed ||
    runtime.state.network?.联机模式 ||
    !(runtime.players instanceof ActorDirectory)
  )
    throw new TypeError('Native seed restoration requires a validated host checkpoint graph');
  const state = stateFor(runtime);
  if (state.disposed || state.busy || state.advancing || state.births.size)
    throw new TypeError('Native seed source birth is already in progress');
  const entries = new Map(),
    origins = new Set(),
    originKeys = new Set();
  const rowKeys = ['id', 'kind', 'actorId', 'itemOwnerId', 'floor', 'x', 'y', 'phase', 'thornTriggered'];
  for (let index = 0; index < input.plants.length; index++) {
    const row = input.plants[index];
    if (
      !plainRecord(row, rowKeys) ||
      !['id', 'actorId'].every((key) => typeof row[key] === 'string' && row[key].length > 0) ||
      !kinds.includes(row.kind) ||
      ![row.floor, row.x, row.y].every(Number.isSafeInteger) ||
      !['active', 'paused', 'stashed'].includes(row.phase) ||
      (row.kind === '荆棘丛' ? typeof row.thornTriggered !== 'boolean' : row.thornTriggered !== null) ||
      !(row.itemOwnerId === null || (typeof row.itemOwnerId === 'string' && row.itemOwnerId.length > 0)) ||
      entries.has(row.id)
    )
      throw new TypeError('Invalid native seed source checkpoint row');
    const plant = items.get(row.id),
      actor = actors.get(row.actorId),
      owner = getItemOwner(plant);
    if (
      !plant ||
      records.has(plant) ||
      !actor ||
      !runtime.players.has(actor.id) ||
      runtime.players.require(actor.id) !== actor ||
      !(actor === runtime.players.local
        ? getNativeSeedPlantLocalDomains(runtime).weapon
        : itemDomainsFor(runtime, actor)?.weapon) ||
      (row.itemOwnerId === null
        ? owner != null
        : !actors.has(row.itemOwnerId) || owner !== actors.get(row.itemOwnerId) || owner !== actor)
    )
      throw new TypeError('Restored seed execution/item owners do not match their actual objects');
    const roots = restoredPlantRoots(runtime, row, plant);
    entries.set(row.id, { row: { ...row }, plant, actor, roots, control: null });
  }
  for (let index = 0; index < input.statusOrigins.length; index++) {
    const origin = input.statusOrigins[index],
      ref = origin?.target,
      entry = entries.get(origin?.plantId);
    if (
      !plainRecord(origin, ['plantId', 'target']) ||
      !entry ||
      entry.row.kind !== '荆棘丛' ||
      !plainRecord(
        ref,
        Object.hasOwn(ref ?? {}, 'partIndex')
          ? ['kind', 'floor', 'index', 'partIndex']
          : ['kind', 'floor', 'index'],
      ) ||
      ref.kind !== 'monster' ||
      ref.floor !== entry.row.floor ||
      !Number.isSafeInteger(ref.index) ||
      ref.index < 0 ||
      (Object.hasOwn(ref, 'partIndex') &&
        (!Number.isSafeInteger(ref.partIndex) || ref.partIndex < 0 || ref.partIndex >= 3)) ||
      entry.row.thornTriggered !== true
    )
      throw new TypeError('Restored thorn origin is outside its native source floor');
    const key = `${ref.floor}:${ref.index}:${ref.partIndex ?? 'head'}`;
    if (originKeys.has(key)) throw new TypeError('Restored thorn origin target is duplicated');
    originKeys.add(key);
    origins.add(origin);
  }
  // A reset can publish through the same runtime.state object. Old controls must be tombstones
  // even when their local actor ID, floor number or root references happen to be reused.
  for (const control of [...state.active]) control.retireForRestore();
  const token = Object.freeze({}),
    birth = {
      runtime,
      state,
      world: runtime.state.world,
      game: runtime.state.game,
      entries,
      origins,
      restoredOrigins: new Set(),
      targets: new Set(),
      open: true,
    };
  restorePlans.set(token, birth);
  state.births.add(birth);
  try {
    for (const entry of entries.values()) {
      createNativeSeedPlantRecord(runtime, entry.actor, entry.plant, {
        x: entry.row.x,
        y: entry.row.y,
        restored: entry.roots,
        birth,
        ...(entry.actor === runtime.players.local
          ? { localDomains: getNativeSeedPlantLocalDomains(runtime) }
          : {}),
      });
      entry.control = records.get(entry.plant).control;
    }
  } catch (error) {
    birth.open = false;
    state.births.delete(birth);
    try {
      for (const entry of entries.values()) {
        try {
          entry.control?.retireForRestore();
        } catch {
          /* Preserve the failed birth error. */
        }
      }
    } finally {
      releaseSeedBirth(token, birth);
    }
    throw error;
  }
  return token;
}

function requireSeedBirth(runtime, token) {
  const birth = restorePlans.get(token);
  if (
    !birth ||
    birth.runtime !== runtime ||
    !birth.open ||
    !birth.state.births.has(birth) ||
    runtime.disposed ||
    runtime.state.world !== birth.world ||
    runtime.state.game !== birth.game
  )
    throw new TypeError('Native seed checkpoint birth has closed or changed');
  return birth;
}

function releaseSeedBirth(token, birth) {
  birth.open = false;
  birth.state.births.delete(birth);
  birth.entries.clear();
  birth.origins.clear();
  birth.restoredOrigins.clear();
  birth.targets.clear();
  restorePlans.delete(token);
}

/** Source-specific, birth-only inert hydration; the native thorn's source really is null. */
export function restoreNativeSeedPlantStatus(runtime, token, origin, target, statusData, source) {
  const birth = requireSeedBirth(runtime, token),
    entry = birth.entries.get(origin?.plantId);
  if (
    !birth.origins.has(origin) ||
    birth.restoredOrigins.has(origin) ||
    birth.targets.has(target) ||
    !entry?.control ||
    source !== null ||
    statusData?.类型 !== '缓慢' ||
    statusData?.图标 !== '慢'
  )
    throw new TypeError('Seed status requires its unconsumed source-null checkpoint origin');
  const ref = origin.target,
    floor = mapGet.call(runtime.state.world.所有地牢层, ref.floor),
    expected = resolveSurvivalCompoundRef(
      runtime,
      floor,
      ref.partIndex === undefined
        ? { monsterIndex: ref.index, giantPart: null }
        : { monsterIndex: null, giantPart: { headIndex: ref.index, partIndex: ref.partIndex } },
    );
  if (target !== expected) throw new TypeError('Seed status target is not its actual native floor reference');
  const status = entry.control.restoreStatus(target, statusData);
  birth.targets.add(target);
  birth.restoredOrigins.add(origin);
  return status;
}

/** Commit closes the inert entry points permanently; later revival requires native floor proof. */
export function commitRestoredNativeSeedPlants(runtime, token) {
  const birth = requireSeedBirth(runtime, token);
  try {
    if (birth.restoredOrigins.size !== birth.origins.size)
      throw new TypeError('Native seed checkpoint omitted an origin status');
    for (const entry of birth.entries.values()) entry.control.validateBirth(entry.row);
    for (const entry of birth.entries.values()) entry.control.restoreFields(entry.row);
    releaseSeedBirth(token, birth);
    return true;
  } catch (error) {
    birth.open = false;
    birth.state.births.delete(birth);
    try {
      for (const entry of birth.entries.values()) {
        try {
          entry.control.retireForRestore();
        } catch {
          /* Preserve the failed birth error. */
        }
      }
    } finally {
      releaseSeedBirth(token, birth);
    }
    throw error;
  }
}

/** Register before native placement, then commit only its actual cell and single timer receipt.
 * Cached floors pause permanent native plants; temporary charged plants use their own manager.
 */
export function prepareNativeSeedPlant(runtime, actor, plant, { x, y, localDomains } = {}) {
  return createNativeSeedPlantRecord(runtime, actor, plant, { x, y, localDomains });
}

function createNativeSeedPlantRecord(runtime, actor, plant, { x, y, localDomains, restored, birth } = {}) {
  if (!plant || typeof plant !== 'object') throw new TypeError('Seed plant must be an object');
  if (records.has(plant)) {
    recordFor(runtime, plant);
    throw new TypeError('Seed plant is already registered');
  }
  // Even invalid constructor drafts retain a tombstone before any selectable native callback.
  records.set(plant, { runtime, record: tombstone(plant, actor) });
  const state = stateFor(runtime),
    directory = runtime.players;
  const local = directory instanceof ActorDirectory && directory.has(actor?.id) && directory.local === actor;
  const domains = local ? localDomains : itemDomainsFor(runtime, actor);
  const source = nativePlant(runtime, plant);
  const stateRoot = runtime.state,
    dataRoot = runtime.data,
    typesRoot = runtime.types,
    gameRoot = stateRoot.game;
  const world = stateRoot.world,
    dungeon = restored?.dungeon ?? world.地牢,
    size = restored?.size ?? world.地牢大小;
  const floor = restored?.floor ?? world.当前层数,
    floors = world.所有地牢层;
  const statuses = restored?.statuses ?? world.怪物状态表,
    animations = restored?.animations ?? world.怪物动画状态,
    roomMap = restored?.roomMap ?? world.房间地图;
  const timers = restored?.timers ?? world.所有计时器,
    data = plant.自定义数据,
    id = plant.唯一标识;
  const cellTypes = dataRoot.单元格类型,
    monsterStates = dataRoot.怪物状态;
  const itemCellType = cellTypes.物品,
    monsterCellType = cellTypes.怪物;
  const activeMonsterState = monsterStates.活跃;
  const point = (px, py) =>
    Number.isSafeInteger(px) &&
    Number.isSafeInteger(py) &&
    px >= 0 &&
    py >= 0 &&
    px < size &&
    py < size &&
    Boolean(dungeon[py]?.[px]);
  if (
    state.disposed ||
    stateRoot.network?.联机模式 ||
    !(directory instanceof ActorDirectory) ||
    (!local && !isWorldActor(runtime, actor)) ||
    !domains?.weapon ||
    !source ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    !Array.isArray(dungeon) ||
    dungeon.length !== size ||
    !point(x, y) ||
    (!restored && dungeon[y][x].关联物品) ||
    occurrences(timers, plant) !== (restored ? 1 : 0) ||
    id == null ||
    !validData(data, source.kind) ||
    plant.能否拾起 !== false ||
    plant.是否正常物品 !== false ||
    (!restored && source.kind !== '荆棘丛' && mapGet.call(data, '耐久') < 0) ||
    !nativeStatuses(statuses) ||
    (source.kind === '荆棘丛' && typeof plant.发挥效果 !== 'boolean') ||
    (!restored && getItemOwner(plant) != null && getItemOwner(plant) !== actor)
  )
    throw new TypeError('Invalid native seed plant draft');

  const weapon = domains.weapon,
    owner = getItemOwner(plant);
  const attributes = actor.attributes,
    position = actor.position,
    inventory = actor.inventory;
  const configuration = new Map(data);
  const mutable = new Set(source.kind === '荆棘丛' ? ['倒计时'] : ['倒计时', '耐久', '冷却剩余']);
  const fields = new Map(
    [
      '强化',
      '颜色索引',
      '能否拾起',
      '是否正常物品',
      '是否隐藏',
      '是否为隐藏物品',
      '阻碍怪物',
      '类型',
      '名称',
      '图标',
      '材质',
      '品质',
      '堆叠数量',
      '最大堆叠数量',
      '已装备',
      '装备槽位',
      '是否被丢弃',
    ].map((key) => [key, plant[key]]),
  );
  const initialX = plant.x,
    initialY = plant.y;
  let expectedX = x,
    expectedY = y,
    expectedRow = dungeon[y],
    expectedCell = dungeon[y][x];
  let cachedFloor = floors instanceof Map ? mapGet.call(floors, floor) : null,
    pausedTimers = restored?.phase === 'paused' ? timers : null;
  const knownTimers = new Set([timers]),
    knownCells = new Set([expectedCell]);
  const statusCleaners = new Map();
  const statusOrigins = new Set();
  const expired = new TypeError('Native seed plant lifetime changed');
  let done = false,
    committed = Boolean(restored),
    busy = false,
    moving = false,
    binding = false;
  let relocationTimers = null,
    relocationCell = null,
    nativeFinishing = false,
    control,
    context = null,
    ports = null,
    generation = null,
    lastPhase = null;

  const actorCurrent = () =>
    !state.disposed &&
    !runtime.state.network?.联机模式 &&
    runtime.state === stateRoot &&
    stateRoot.game === gameRoot &&
    runtime.data === dataRoot &&
    runtime.types === typesRoot &&
    dataRoot.单元格类型 === cellTypes &&
    dataRoot.怪物状态 === monsterStates &&
    runtime.players === directory &&
    directory.has(actor.id) &&
    directory.require(actor.id) === actor &&
    (local
      ? directory.local === actor && localDomains === domains
      : isWorldActor(runtime, actor) && itemDomainsFor(runtime, actor) === domains) &&
    domains.weapon === weapon &&
    actor.attributes === attributes &&
    actor.position === position &&
    actor.inventory === inventory &&
    runtime.state.world === world &&
    world.所有地牢层 === floors &&
    nativeStatuses(statuses);
  const configurationCurrent = (ignorePosition = false) => {
    if (
      typesRoot[source.kind]?.prototype !== source.prototype ||
      Object.getPrototypeOf(plant) !== source.prototype ||
      getItemOwner(plant) !== owner ||
      plant.唯一标识 !== id ||
      plant.自定义数据 !== data ||
      !validData(data, source.kind) ||
      data.size !== configuration.size ||
      (source.kind === '荆棘丛' && typeof plant.发挥效果 !== 'boolean')
    )
      return false;
    for (const [key, method] of source.methods) if (plant[key] !== method) return false;
    for (const [key, value] of fields) if (!Object.is(plant[key], value)) return false;
    for (const [key, value] of configuration)
      if (!mutable.has(key) && (!mapHas.call(data, key) || !Object.is(mapGet.call(data, key), value)))
        return false;
    if (ignorePosition) return true;
    return committed
      ? plant.x === expectedX && plant.y === expectedY
      : (plant.x === initialX || plant.x === expectedX) && (plant.y === initialY || plant.y === expectedY);
  };
  const activeRoots = () =>
    world.地牢 === dungeon &&
    world.当前层数 === floor &&
    world.地牢大小 === size &&
    world.怪物状态表 === statuses &&
    world.怪物动画状态 === animations &&
    world.房间地图 === roomMap;
  const originalCell = () => dungeon[expectedY] === expectedRow && expectedRow[expectedX] === expectedCell;
  const claimTimers = () => {
    const currentTimers = world.所有计时器;
    if (
      occurrences(currentTimers, plant) !== 1 ||
      world.所有计时器 !== currentTimers ||
      !actorCurrent() ||
      !activeRoots() ||
      !configurationCurrent() ||
      !originalCell() ||
      expectedCell.关联物品 !== plant
    )
      return false;
    // Native expiry/filter may replace the array. Only a still-deployed same-world source
    // with exactly one registration can prove inheritance of the new timer root.
    knownTimers.add(currentTimers);
    return true;
  };
  const phase = () => {
    if (done || !actorCurrent() || !configurationCurrent() || !originalCell()) return 'expired';
    if (activeRoots()) {
      if (!committed) {
        const count = occurrences(timers, plant);
        return world.所有计时器 === timers &&
          count >= 0 &&
          count <= 1 &&
          (expectedCell.关联物品 == null || expectedCell.关联物品 === plant)
          ? 'draft'
          : 'expired';
      }
      if (
        stashedPlantReceipt(runtime, plant, {
          world,
          game: gameRoot,
          dungeon,
          floor,
          x: expectedX,
          y: expectedY,
          cell: expectedCell,
        })
      ) {
        knownTimers.add(world.所有计时器);
        return 'stashed';
      }
      if (pausedTimers) {
        // First resume is a restoration, not evidence of a native same-floor filter. It must
        // return the exact timer root retained in the cached pause receipt before inheriting
        // any later, legitimately filtered current-floor arrays.
        const cached = mapGet.call(floors, floor);
        if (
          world.所有计时器 !== pausedTimers ||
          cached !== cachedFloor ||
          cached.地牢数组 !== dungeon ||
          cached.房间地图 !== roomMap ||
          cached.所有计时器 !== pausedTimers ||
          (Object.hasOwn(cached, '怪物状态表') && cached.怪物状态表 !== statuses) ||
          (Object.hasOwn(cached, '怪物动画状态') && cached.怪物动画状态 !== animations)
        )
          return 'expired';
        pausedTimers = null;
      }
      return expectedCell.关联物品 === plant && claimTimers() ? 'active' : 'expired';
    }
    if (!committed || world.当前层数 === floor || !(floors instanceof Map)) return 'expired';
    const cached = mapGet.call(floors, floor);
    if (
      !cached ||
      (cachedFloor && cached !== cachedFloor) ||
      cached.地牢数组 !== dungeon ||
      cached.房间地图 !== roomMap ||
      !knownTimers.has(cached.所有计时器) ||
      (pausedTimers && cached.所有计时器 !== pausedTimers) ||
      occurrences(cached.所有计时器, plant) !== 1 ||
      expectedCell.关联物品 !== plant ||
      (Object.hasOwn(cached, '怪物状态表') && cached.怪物状态表 !== statuses) ||
      (Object.hasOwn(cached, '怪物动画状态') && cached.怪物动画状态 !== animations)
    )
      return 'expired';
    cachedFloor = cached;
    pausedTimers = cached.所有计时器;
    return 'paused';
  };
  const finish = (quiet = false) => {
    if (done) return false;
    done = true;
    if (generation) generation.valid = false;
    state.active.delete(control);
    const errors = [];
    const clean = (operation) => {
      try {
        operation();
      } catch (error) {
        errors.push(error);
      }
    };
    const advancing = state.advancing > 0;
    for (const cell of knownCells)
      clean(() => {
        if (cell.关联物品 !== plant) return;
        cell.关联物品 = null;
        if (cell.类型 === itemCellType) cell.类型 = cell.关联怪物 ? monsterCellType : null;
      });
    if (advancing)
      clean(() => {
        const currentTimers = world.所有计时器;
        const ownsCurrentTimers = () =>
          runtime.state.world === world &&
          world.当前层数 === floor &&
          world.地牢 === dungeon &&
          world.所有计时器 === currentTimers &&
          knownTimers.has(currentTimers);
        if (!ownsCurrentTimers()) return;
        // The native turn holds the old array in forEach. Publish a compact successor, then
        // leave tombstone slots in old roots so the next timer keeps its original index.
        const filtered = arrayFilter.call(currentTimers, (entry) => entry != null && entry !== plant);
        if (!ownsCurrentTimers()) return;
        world.所有计时器 = filtered;
        const ownsPublishedTimers = () =>
          runtime.state.world === world &&
          world.当前层数 === floor &&
          world.地牢 === dungeon &&
          world.所有计时器 === filtered &&
          world.所有地牢层 === floors;
        if (!ownsPublishedTimers() || !(floors instanceof Map)) return;
        const cached = mapGet.call(floors, floor);
        if (
          cached &&
          (!cachedFloor || cached === cachedFloor) &&
          cached.地牢数组 === dungeon &&
          cached.房间地图 === roomMap &&
          cached.所有计时器 === currentTimers &&
          ownsPublishedTimers() &&
          mapGet.call(floors, floor) === cached
        ) {
          cached.所有计时器 = filtered;
          cachedFloor = cached;
        }
      });
    for (const list of knownTimers)
      clean(() => {
        for (let index = list.length - 1; index >= 0; index--)
          if (list[index] === plant) {
            if (advancing) list[index] = null;
            else arraySplice.call(list, index, 1);
          }
      });
    const cleaners = [...statusCleaners];
    statusCleaners.clear();
    for (const [status, dispose] of cleaners)
      clean(() => {
        if (!quiet) return dispose();
        retireActorStatusEffect(status);
        const target = status.关联怪物;
        if (target && Reflect.apply(statusGet, statuses, [target]) === status)
          Reflect.apply(statusDelete, statuses, [target]);
      });
    for (const origin of statusOrigins) clean(() => retireOrigin(origin));
    statusOrigins.clear();
    if (errors.length) throw errors[0];
    return true;
  };
  const check = () => {
    // Relocation owns its temporary empty footprint/coordinates. A retained callback must
    // not enter it, but must not retire that otherwise valid in-flight transaction either.
    if (moving || birth?.open) throw expired;
    const currentPhase = phase();
    if (currentPhase === 'active' || currentPhase === 'draft') return;
    if (currentPhase === 'expired') finish();
    throw expired;
  };
  const statusGet = Object.getPrototypeOf(statuses) === WeakMap.prototype ? WeakMap.prototype.get : mapGet,
    statusSet = Object.getPrototypeOf(statuses) === WeakMap.prototype ? WeakMap.prototype.set : mapSet,
    statusDelete =
      Object.getPrototypeOf(statuses) === WeakMap.prototype ? WeakMap.prototype.delete : Map.prototype.delete;
  const targetBelongs = (target) => {
    const list = activeRoots() ? world.所有怪物 : cachedFloor?.所有怪物;
    return (
      Array.isArray(list) &&
      (list.includes(target) ||
        list.some(
          (head) =>
            typeof typesRoot.巨人怪物 === 'function' &&
            head instanceof typesRoot.巨人怪物 &&
            head.部位列表?.includes(target),
        ))
    );
  };
  const originShapeCurrent = (origin) =>
    source.kind === '荆棘丛' &&
    origin.plant === plant &&
    origin.floor === floor &&
    origin.statuses === statuses &&
    origin.status.关联怪物 === origin.target &&
    origin.status.来源 === null &&
    origin.status.类型 === '缓慢' &&
    getStatusContext(origin.status)?.actor === actor;
  const originPresent = (origin) =>
    targetBelongs(origin.target) &&
    Reflect.apply(statusGet, statuses, [origin.target]) === origin.status &&
    isActorStatusActive(origin.status);
  const originCurrent = (origin) => originShapeCurrent(origin) && originPresent(origin);
  const retireOrigin = (origin) => {
    retireActorStatusEffect(origin.status);
    if (Reflect.apply(statusGet, statuses, [origin.target]) === origin.status)
      Reflect.apply(statusDelete, statuses, [origin.target]);
  };
  const registerOrigin = (status) => {
    const target = status.关联怪物;
    const origin = { plant, status, target, floor, statuses };
    if (!originCurrent(origin)) throw new TypeError('Thorn status lost its native source receipt');
    statusOrigins.add(origin);
    return origin;
  };
  const base = getPlantWorldPorts(runtime);
  const makePorts = (scope, epoch) => {
    const scopeCheck = () => {
      if (generation !== epoch || !epoch.valid) throw expired;
      check();
      scope.check();
    };
    const lifetime = {
      actor,
      world,
      dungeon,
      statuses,
      animations,
      roomMap,
      size,
      check: scopeCheck,
      expired,
      current: () => generation === epoch && epoch.valid && scope.current(),
      damage(target, amount, sourceItem, guard = scopeCheck) {
        guard();
        const result = scope.damage(target, amount, sourceItem);
        guard();
        return result;
      },
    };
    const guardCall = (method, receiver, args = [], guard = scopeCheck) => {
      guard();
      const result = Reflect.apply(method, receiver, args);
      guard();
      return result;
    };
    const navigation = local ? null : getWorldActorNavigation(runtime, actor);
    const monsters = createChargedWandMonsterEffects(runtime, lifetime, scopeCheck);
    const effect = (name, override) => {
      scopeCheck();
      const method = override ?? guardCall(base.effects[name], base.effects);
      return (...args) => guardCall(method, undefined, args);
    };
    const notificationCheck = () => {
      if (!done) return scopeCheck();
      if (
        generation !== epoch ||
        !nativeFinishing ||
        !busy ||
        !actorCurrent() ||
        !activeRoots() ||
        !configurationCurrent() ||
        getWorldFloorEpoch(runtime) !== epoch.floorEpoch
      )
        throw expired;
    };
    return {
      ...base,
      seedPlant: undefined, // The original native updater below must not redispatch into us.
      check: scopeCheck,
      canTarget: monsters.canTarget,
      world: {
        dungeon,
        dungeonSize: size,
        monsterAnimations: animations,
        get monsters() {
          scopeCheck();
          const list = world.所有怪物;
          scopeCheck();
          return list;
        },
        get timers() {
          scopeCheck();
          return world.所有计时器;
        },
      },
      types: {
        ...base.types,
        getActiveMonsterStatus: () => (scopeCheck(), activeMonsterState),
        getMonsterCellType: () => (scopeCheck(), monsterCellType),
      },
      effects: {
        ...base.effects,
        getNotify() {
          notificationCheck();
          const method = local
            ? guardCall(base.effects.getNotify, base.effects, [], notificationCheck)
            : () => {};
          return (...args) => guardCall(method, undefined, args, notificationCheck);
        },
        getRender: () => effect('getRender'),
        getCheckLineOfSight: () => effect('getCheckLineOfSight', navigation?.lineOfSight),
        getStraightPath: () => effect('getStraightPath', navigation?.straightPath),
        getPlanCellEffects: () => effect('getPlanCellEffects'),
      },
      monster: {
        ...base.monster,
        getDamage: (target) => (amount, sourceItem) => monsters.damage(target, amount, sourceItem),
        moveTarget: (target, dx, dy) => monsters.knockback(monsters.resolveTarget(target), dx, dy),
      },
      getNow: () => guardCall(base.getNow, base),
    };
  };
  const generationCurrent = (epoch) =>
    !done &&
    !moving &&
    generation === epoch &&
    epoch.valid &&
    !birth?.open &&
    (phase() === 'active' || (binding && phase() === 'draft'));
  const hydrateOrigin = (target, record, previous = null) => {
    const epoch = generation,
      scope = context;
    const request = { context: scope, target, record, previous };
    const proofCheck = () => {
      if (
        done ||
        moving ||
        generation !== epoch ||
        !epoch?.valid ||
        context !== scope ||
        !actorCurrent() ||
        !configurationCurrent() ||
        phase() === 'expired' ||
        source.kind !== '荆棘丛' ||
        !targetBelongs(target) ||
        (previous &&
          ![...statusOrigins].some(
            (origin) => origin.target === target && origin.status === previous && originCurrent(origin),
          ))
      )
        throw expired;
    };
    return withProjectileProof(
      runtime,
      actor,
      plant,
      'status',
      epoch.lease,
      proofCheck,
      (proof) =>
        restoreNativeSeedPlantProjectileStatus(runtime, actor, plant, scope, proof, target, record, previous),
      request,
    );
  };
  const renew = () => {
    const nextPhase = phase();
    if (done || moving || !['draft', 'active', 'paused', 'stashed'].includes(nextPhase)) throw expired;
    const previous = generation;
    if (previous) previous.valid = false;
    const epoch = { valid: true, floorEpoch: getWorldFloorEpoch(runtime), lease: null };
    generation = epoch;
    const lease = {
      dungeon,
      statuses,
      previous: context,
      lifecycle: {
        ...(local ? { localDomains } : {}),
        current: () => generationCurrent(epoch),
        shouldTickStatus: () => generationCurrent(epoch) && phase() === 'active',
        status(scope, status, dispose) {
          // Source-null slow effects need an actual constructor receipt; source fields are
          // deliberately insufficient to infer which thorn bush created a merged effect.
          if (done || generation !== epoch || !epoch.valid || !scope.current()) dispose();
          else if (source.kind === '荆棘丛' && status.类型 === '缓慢' && status.来源 === null)
            registerOrigin(status);
          else statusCleaners.set(status, dispose);
        },
      },
    };
    epoch.lease = lease;
    const proofCheck = () => {
      if (
        done ||
        moving ||
        generation !== epoch ||
        !epoch.valid ||
        !actorCurrent() ||
        !configurationCurrent() ||
        !originalCell() ||
        phase() === 'expired'
      )
        throw expired;
    };
    context = withProjectileProof(runtime, actor, plant, 'context', lease, proofCheck, (proof) =>
      renewNativeSeedPlantProjectileContext(runtime, actor, plant, proof),
    );
    // The binding check has consumed the old context. Do not retain a chain of every floor
    // generation through the new context's lifecycle/epoch lease in a long-lived room.
    lease.previous = null;
    ports = makePorts(context, epoch);
    // Replace only each exact live captured map entry, without constructor/receive/stack/tick.
    // Old instances are permanently retired even when this very same native floor returns.
    for (const origin of statusOrigins) {
      if (!originPresent(origin)) {
        retireOrigin(origin);
        statusOrigins.delete(origin);
        continue;
      }
      if (!originShapeCurrent(origin)) throw new TypeError('Thorn status origin receipt changed');
      const oldStatus = origin.status;
      const nextStatus = hydrateOrigin(origin.target, oldStatus, oldStatus);
      if (Reflect.apply(statusGet, statuses, [origin.target]) !== oldStatus) throw expired;
      Reflect.apply(statusSet, statuses, [origin.target, nextStatus]);
      retireActorStatusEffect(oldStatus);
      origin.status = nextStatus;
    }
    lastPhase = nextPhase;
  };
  const movingCurrent = () =>
    !done &&
    moving &&
    committed &&
    actorCurrent() &&
    activeRoots() &&
    configurationCurrent(true) &&
    originalCell() &&
    world.所有计时器 === relocationTimers &&
    occurrences(relocationTimers, plant) === 1 &&
    (!relocationCell ||
      (dungeon[relocationCell.y] === relocationCell.row &&
        relocationCell.row[relocationCell.x] === relocationCell.cell));
  const movingPresent = () =>
    movingCurrent() && point(plant.x, plant.y) && dungeon[plant.y][plant.x].关联物品 === plant;
  const relocation = createWorldEntityRelocation(runtime, plant, {
    kind: 'item',
    current: movingCurrent,
    present: movingPresent,
    busy: () => busy,
    retire: finish,
  });
  const run = (operation, expectedScope = null) => {
    if (
      done ||
      !committed ||
      birth?.open ||
      busy ||
      moving ||
      relocation.active ||
      (expectedScope && expectedScope !== context)
    )
      return false;
    control.prepare();
    if (expectedScope && expectedScope !== context) return false;
    const currentPhase = phase();
    if (currentPhase === 'expired') {
      finish();
      return false;
    }
    if (currentPhase === 'paused' || currentPhase === 'stashed') return false;
    if (typeof operation !== 'function') throw new TypeError('Seed plant operation must be a function');
    busy = true;
    state.busy++;
    try {
      check();
      const result = operation(context);
      if (!done) check();
      return result;
    } catch (error) {
      const after = phase();
      if (error === expired || done || after === 'expired' || after === 'paused' || after === 'stashed') {
        if (!done && after === 'expired') finish();
        return false;
      }
      finish();
      throw error;
    } finally {
      busy = false;
      state.busy--;
      nativeFinishing = false;
      if (!done && phase() === 'expired') finish();
    }
  };
  const record = Object.freeze({
    actor,
    plant,
    get context() {
      return context;
    },
    get check() {
      const epoch = generation,
        scope = context,
        bornClosed = Boolean(birth?.open);
      return () => {
        if (bornClosed || generation !== epoch || !epoch?.valid || context !== scope) throw expired;
        return check();
      };
    },
    finish,
    get run() {
      const epoch = generation,
        scope = context,
        bornClosed = Boolean(birth?.open);
      return (operation, expectedScope = scope) => {
        if (
          bornClosed ||
          generation !== epoch ||
          !epoch?.valid ||
          context !== scope ||
          expectedScope !== scope
        )
          return false;
        return run(operation, scope);
      };
    },
    get current() {
      const epoch = generation,
        scope = context,
        bornClosed = Boolean(birth?.open);
      return () =>
        !bornClosed &&
        generation === epoch &&
        epoch?.valid &&
        context === scope &&
        !moving &&
        committed &&
        !birth?.open &&
        phase() === 'active' &&
        Boolean(scope?.current());
    },
    commit() {
      if (done || moving || committed) return false;
      check();
      if (
        !activeRoots() ||
        plant.x !== expectedX ||
        plant.y !== expectedY ||
        !originalCell() ||
        expectedCell.关联物品 !== plant ||
        occurrences(world.所有计时器, plant) !== 1
      ) {
        finish();
        return false;
      }
      committed = true;
      try {
        check();
      } catch (error) {
        if (error === expired) return false;
        throw error;
      }
      lastPhase = 'active';
      return true;
    },
    get update() {
      const epoch = generation,
        scope = context,
        selectedPorts = ports,
        bornClosed = Boolean(birth?.open);
      return () => {
        if (bornClosed || generation !== epoch || !epoch?.valid || context !== scope) return false;
        state.advancing++;
        try {
          return run(() => {
            if (!committed) return false;
            const remove = () => {
              nativeFinishing = true;
              return finish();
            };
            if (source.kind === '护卫植物') return updateGuardPlant(plant, selectedPorts, remove);
            if (source.kind === '远射植物') return updateRangedPlant(plant, selectedPorts, remove);
            return updateThornBush(plant, { remove });
          }, scope);
        } finally {
          state.advancing--;
        }
      };
    },
    get relocate() {
      const epoch = generation,
        scope = context,
        bornClosed = Boolean(birth?.open);
      return (nextX, nextY, externalCheck = () => {}) => {
        if (
          bornClosed ||
          generation !== epoch ||
          !epoch?.valid ||
          context !== scope ||
          done ||
          birth?.open ||
          busy ||
          moving ||
          relocation.active
        )
          return false;
        control.prepare();
        if (generation !== epoch || context !== scope) return false;
        const before = phase();
        if (before === 'expired') {
          finish();
          return false;
        }
        if (before !== 'active' || !committed) return false;
        moving = true;
        state.busy++;
        relocationTimers = world.所有计时器;
        relocationCell = point(nextX, nextY)
          ? { x: nextX, y: nextY, row: dungeon[nextY], cell: dungeon[nextY][nextX] }
          : null;
        if (relocationCell) knownCells.add(relocationCell.cell);
        try {
          const result = relocation.move(nextX, nextY, externalCheck);
          if (
            result &&
            movingPresent() &&
            plant.x === nextX &&
            plant.y === nextY &&
            relocationCell &&
            relocationCell.cell.关联物品 === plant
          ) {
            expectedX = nextX;
            expectedY = nextY;
            expectedRow = relocationCell.row;
            expectedCell = relocationCell.cell;
            return true;
          }
          return false;
        } finally {
          moving = false;
          relocationTimers = null;
          relocationCell = null;
          state.busy--;
          if (!done && phase() === 'expired') finish();
        }
      };
    },
    get committed() {
      return committed;
    },
    get retired() {
      return done;
    },
    get phase() {
      return phase();
    },
  });
  control = {
    actor,
    plant,
    finish,
    retireForRestore: () => finish(true),
    invalidate() {
      // Departure stores the latest native filtered timer array. Claim that still-live
      // same-floor receipt before its grid is cached, then permanently close this generation.
      if (!done && !moving) phase();
      if (generation) generation.valid = false;
    },
    prepare() {
      if (done || birth?.open || busy || moving || relocation.active) return;
      const nextPhase = phase();
      if (nextPhase === 'expired') return finish();
      if (
        !generation?.valid ||
        getWorldFloorEpoch(runtime) !== generation.floorEpoch ||
        nextPhase !== lastPhase
      ) {
        try {
          renew();
        } catch (error) {
          try {
            finish(true);
          } catch {
            /* Preserve the failed generation error. */
          }
          throw error;
        }
      }
    },
    snapshot() {
      const sourcePhase = phase();
      if (
        done ||
        !committed ||
        birth?.open ||
        busy ||
        moving ||
        relocation.active ||
        !['active', 'paused', 'stashed'].includes(sourcePhase)
      )
        throw new TypeError('Checkpoint seed plant has no complete native source receipt');
      if (owner != null && (!directory.has(owner.id) || directory.require(owner.id) !== owner))
        throw new TypeError('Checkpoint seed plant item owner was removed');
      const origins = [];
      for (const origin of statusOrigins) {
        if (!originPresent(origin)) continue;
        if (!originShapeCurrent(origin))
          throw new TypeError('Checkpoint thorn status lost its original source receipt');
        origins.push(origin);
      }
      if (origins.length && plant.发挥效果 !== true)
        throw new TypeError('Thorn status has no actual native contact');
      return {
        row: {
          id: String(id),
          kind: source.kind,
          actorId: actor.id,
          itemOwnerId: owner?.id ?? null,
          floor,
          x: expectedX,
          y: expectedY,
          phase: sourcePhase,
          thornTriggered: source.kind === '荆棘丛' ? plant.发挥效果 : null,
        },
        origins,
      };
    },
    restoreStatus(target, data) {
      if (!birth?.open) throw new TypeError('Seed status birth has already closed');
      const status = hydrateOrigin(target, data);
      statusOrigins.add({ plant, status, target, floor, statuses });
      return status;
    },
    validateBirth(row) {
      if (
        !birth?.open ||
        done ||
        !committed ||
        phase() !== row.phase ||
        String(id) !== row.id ||
        source.kind !== row.kind ||
        actor.id !== row.actorId ||
        (owner?.id ?? null) !== row.itemOwnerId ||
        expectedX !== row.x ||
        expectedY !== row.y ||
        floor !== row.floor ||
        !generation?.valid ||
        getWorldFloorEpoch(runtime) !== generation.floorEpoch ||
        [...statusOrigins].some((origin) => !originCurrent(origin))
      )
        throw new TypeError('Restored native seed plant graph changed during birth');
      if (statusOrigins.size && row.thornTriggered !== true)
        throw new TypeError('Restored thorn origin omitted its native contact state');
    },
    restoreFields(row) {
      if (source.kind === '荆棘丛') plant.发挥效果 = row.thornTriggered;
    },
  };
  records.set(plant, { runtime, record, control });
  state.active.add(control);
  binding = true;
  try {
    renew();
    if (!restored) check();
    else if (phase() !== restored.phase) throw expired;
  } catch (error) {
    finish();
    throw error;
  } finally {
    binding = false;
  }
  return record;
}
