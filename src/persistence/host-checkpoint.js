import { createPlayerAttributes } from '../state/defaults.js';
import { isTimedMonsterReferenceList } from '../features/persistence/timed-monsters.js';
import { isArmorChargeData } from '../features/player/armor-charge-data.js';
import { checkpointCarriedNpcAliases, readHostInteractions } from './host-interactions.js';
import { checkpointFusionRoots } from './host-fusion.js';
import { readHostSeedPlants, validateHostSeedPlantsShape } from './host-seed-plants.js';
import { readHostChargedPlants, validateHostChargedPlantsShape } from './host-charged-plants.js';
import { readHostTrackingWind, validateHostTrackingWindShape } from './host-tracking-wind.js';
import { readRecipeList } from '../features/crafting/recipe-knowledge.js';
import { isGameSetup } from '../features/network/game-setup.js';
import { isTeleportPointList } from '../features/network/teleport-state.js';
import { isCustomMapSummary, isCustomMapPlayerDefaults } from '../features/network/custom-map.js';
import { customMapStairIdentity } from '../features/world/stair-placeholder-identity.js';
import { PASSIVE_SCROLL_NAMES } from '../features/items/scroll-lifecycle.js';

/** A disk checkpoint is an explicit rules-host operation, not a v1 save or network snapshot. */
export const HOST_CHECKPOINT_FORMAT = 'chinese-dungeon-host-checkpoint';
export const HOST_CHECKPOINT_VERSION = 8;

/** Helpers consume validated data, never an untrusted actor capability. v1's
 * physical local is actors[0]; v2 preserves the engine record separately.
 */
export function checkpointEngineActor(saved) {
  return saved.version === 1 ? saved.actors[0] : saved.engine.actor;
}
export function checkpointOtherActors(saved) {
  return saved.version === 1 ? saved.actors.slice(1) : saved.actors;
}
export function checkpointActorRecords(saved) {
  return saved.version === 1 ? saved.actors : [saved.engine.actor, ...saved.actors];
}
export function checkpointEngineIsObserver(saved) {
  return saved.version >= 2 && saved.engine.role === 'observer';
}
export const checkpointPlayerFields = Object.freeze([
  'position',
  'attributes',
  'initialAttributes',
  'permanentBuffs',
  'profession',
  'equipmentCapacity',
  'totalTurns',
  'visitedRooms',
  'movementHistory',
  'spawnPosition',
  'deathCount',
  'totalDamageTaken',
  'lastDeath',
  'checkpoint',
  'revealedCells',
  'inventoryCapacity',
  'equipmentPage',
  'equipmentPageSize',
  'equipmentPageLimit',
  'isResting',
]);
export const checkpointSetFields = Object.freeze(['visitedRooms', 'revealedCells']);

const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const point = (value) => object(value) && counter(value.x) && counter(value.y);
const identity = (value) => typeof value === 'string' && value.startsWith('Symbol(') && value.endsWith(')');
const actorId = (value) => typeof value === 'string' && value.trim().length > 0 && value.length <= 256;
const list = (value, check) => Array.isArray(value) && value.every(check);
const unique = (value) => new Set(value).size === value.length;
const ids = (value) => list(value, identity) && unique(value);
const item = (value) =>
  object(value) && typeof value.类名 === 'string' && identity(value.唯一标识符串) && object(value.配置);
const mercenaryId = (value) => typeof value === 'string' && /^mercenary:(?:0|[1-9]\d{0,2})$/.test(value);
const corrosionSource = (value) =>
  object(value) &&
  value.kind === 'corrosion-source' &&
  value.version === 1 &&
  counter(value.id) &&
  actorId(value.ownerId) &&
  typeof value.enhanced === 'boolean' &&
  Number.isFinite(value.strength) &&
  value.strength > 0 &&
  counter(value.duration) &&
  value.duration > 0 &&
  Object.keys(value).length === 7 &&
  Object.keys(value).every((key) =>
    ['kind', 'version', 'id', 'ownerId', 'enhanced', 'strength', 'duration'].includes(key),
  );
const worldSnare = (value) =>
  object(value) &&
  value.version === 1 &&
  identity(value.sourceId) &&
  Number.isSafeInteger(value.floor) &&
  counter(value.x) &&
  counter(value.y) &&
  Object.keys(value).length === 5 &&
  Object.keys(value).every((key) => ['version', 'sourceId', 'floor', 'x', 'y'].includes(key));
const reference = (value, allowCorrosion = false) =>
  value === null ||
  (object(value) &&
    ((value.kind === 'item' &&
      identity(value.id) &&
      (value.active === undefined || typeof value.active === 'boolean')) ||
      (value.kind === 'actor' && actorId(value.id)) ||
      (value.kind === 'mercenary' && mercenaryId(value.id)) ||
      (value.kind === 'monster' &&
        Number.isSafeInteger(value.floor) &&
        counter(value.index) &&
        (value.partIndex === undefined || (counter(value.partIndex) && value.partIndex < 3))) ||
      (value.kind === 'point' && point(value)) ||
      (value.kind === 'value' && ['string', 'number', 'boolean'].includes(typeof value.value)) ||
      (allowCorrosion && corrosionSource(value))));
const status = (value) =>
  object(value) &&
  ['类型', '颜色', '图标'].every((key) => typeof value[key] === 'string') &&
  counter(value.持续时间) &&
  value.持续时间 > 0 &&
  counter(value.剩余回合) &&
  Number.isFinite(value.强度) &&
  value.强度 > 0 &&
  reference(value.source, true) &&
  (value.source?.kind !== 'corrosion-source' || value.类型 === '腐蚀') &&
  (value.worldSnare === undefined ||
    (worldSnare(value.worldSnare) &&
      value.类型 === '牵制' &&
      value.颜色 === '#FFFFFF' &&
      value.图标 === '网' &&
      value.source === null &&
      value.强度 <= 5 &&
      value.armorCharges === undefined)) &&
  isArmorChargeData(value);
const check = (condition, message) => {
  if (!condition) {
    // Invariant labels are source-owned, not saved input. Dynamic identity labels
    // remain local; only a bounded fixed-category code crosses the worker boundary.
    const category = message.startsWith('private item has another owner or world location:')
      ? 'PRIVATE_ITEM_OVERLAP'
      : message.startsWith('item appears on multiple floors:')
        ? 'WORLD_ITEM_OVERLAP'
        : message.startsWith('conflicting item records:')
          ? 'ITEM_CONFLICT'
          : /^[a-zA-Z0-9 /-]{1,128}$/.test(message)
            ? message
                .toUpperCase()
                .replace(/[^A-Z0-9]+/g, '_')
                .slice(0, 40)
            : 'INVALID';
    throw Object.assign(new TypeError(`Host checkpoint: ${message}`), {
      code: 'CHECKPOINT_DATA_' + category,
    });
  }
};
const attributeDefaults = createPlayerAttributes();
const attributes = (value) =>
  object(value) &&
  Object.entries(attributeDefaults).every(
    ([key, original]) =>
      Object.hasOwn(value, key) &&
      (Array.isArray(original)
        ? Array.isArray(value[key])
        : typeof value[key] === typeof original ||
          (typeof original === 'boolean' && Number.isFinite(value[key]))),
  );

/** Reject non-data/prototype keys before any native construction or reset. Input is always JSON text. */
function checkPlainData(root) {
  const stack = [[root, 0]];
  let nodes = 0;
  while (stack.length) {
    const [value, depth] = stack.pop();
    check(++nodes <= 4000000 && depth <= 64, 'data exceeds checkpoint limits');
    if (value === null || ['string', 'boolean'].includes(typeof value)) continue;
    if (typeof value === 'number') {
      check(Number.isFinite(value), 'non-finite data');
      continue;
    }
    check(typeof value === 'object', 'non-data value');
    for (const [key, entry] of Object.entries(value)) {
      check(!['__proto__', 'prototype', 'constructor'].includes(key), 'unsafe data key');
      stack.push([entry, depth + 1]);
    }
  }
}

export function checkpointRecordKey(value) {
  if (Array.isArray(value)) return '[' + value.map(checkpointRecordKey).join(',') + ']';
  if (object(value))
    return (
      '{' +
      Object.keys(value)
        .sort()
        .map((key) => JSON.stringify(key) + ':' + checkpointRecordKey(value[key]))
        .join(',') +
      '}'
    );
  return JSON.stringify(value);
}

/** Include embedded pet gear, merchant stock and monster drops; stair placeholders share native IDs. */
export function checkpointItemRecords(root) {
  const result = new Map(),
    stack = [root];
  while (stack.length) {
    const value = stack.pop();
    if (!value || typeof value !== 'object') continue;
    if (item(value) && value.类名 !== 'Object') {
      const id = value.唯一标识符串;
      const old = result.get(id);
      check(
        !old || checkpointRecordKey(old) === checkpointRecordKey(value),
        `conflicting item records: ${id}`,
      );
      result.set(id, value);
    }
    stack.push(...Object.values(value));
  }
  return result;
}

function validateActor(record, size, localDead = false, pendingLock = false, fusionRoots = []) {
  check(object(record) && actorId(record.id) && typeof record.downed === 'boolean', 'invalid actor');
  const state = record.state;
  check(
    record.lastMoveDirection == null || ['上', '下', '左', '右'].includes(record.lastMoveDirection),
    'invalid last movement direction',
  );
  check(
    object(state) &&
      Object.keys(state).length === checkpointPlayerFields.length &&
      checkpointPlayerFields.every((key) => Object.hasOwn(state, key)),
    'incomplete player state',
  );
  check(
    [state.position, state.spawnPosition].every((p) => point(p) && p.x < size && p.y < size),
    'player outside floor',
  );
  check(
    attributes(state.attributes) &&
      attributes(state.initialAttributes) &&
      object(state.permanentBuffs) &&
      Array.isArray(state.permanentBuffs.已获得效果),
    'invalid player attributes',
  );
  check(
    Number.isFinite(state.attributes.当前生命值) &&
      Number.isFinite(state.attributes.当前能量值) &&
      (state.attributes.允许移动 === 0 || ((localDead || pendingLock) && state.attributes.允许移动 === 1)),
    'invalid player resources or movement lock',
  );
  check(state.profession === null || typeof state.profession === 'string', 'invalid profession');
  check(
    [
      'equipmentCapacity',
      'totalTurns',
      'deathCount',
      'inventoryCapacity',
      'equipmentPage',
      'equipmentPageSize',
      'equipmentPageLimit',
    ].every((key) => counter(state[key])),
    'invalid player counters',
  );
  check(Number.isFinite(state.totalDamageTaken) && state.totalDamageTaken >= 0, 'invalid damage total');
  check(
    state.equipmentPageSize > 0 &&
      state.equipmentPageLimit > 0 &&
      state.equipmentPage < state.equipmentPageLimit,
    'invalid equipment page',
  );
  check(
    typeof state.checkpoint === 'boolean' &&
      typeof state.isResting === 'boolean' &&
      (state.lastDeath === null || object(state.lastDeath)),
    'invalid player flags',
  );
  check(
    checkpointSetFields.every((key) => Array.isArray(state[key]) && unique(state[key])) &&
      list(state.movementHistory, (v) => ['上', '右', '下', '左', '等待'].includes(v)),
    'invalid player exploration or history',
  );
  // Additive native actor data: old checkpoints retain their exact strict player-state shape.
  check(
    record.teleportPoints === undefined || isTeleportPointList(record.teleportPoints),
    'invalid private teleport points',
  );
  check(
    list(record.items, item) && unique(record.items.map((entry) => entry.唯一标识符串)),
    'invalid private item records',
  );
  if (record.activeScrolls !== undefined) {
    check(
      list(record.activeScrolls, (id) => typeof id === 'string') && unique(record.activeScrolls),
      'invalid active scroll IDs',
    );
    const items = new Map(record.items.map((entry) => [entry.唯一标识符串, entry]));
    check(
      record.activeScrolls.every(
        (id) =>
          typeof id === 'string' &&
          record.inventory?.includes(id) &&
          record.equipment?.some((entry) => entry.id === id) &&
          PASSIVE_SCROLL_NAMES.includes(items.get(id)?.类名),
      ),
      'invalid active passive scroll membership',
    );
  }
  if (record.timedItems !== undefined) {
    check(
      list(
        record.timedItems,
        (entry) =>
          object(entry) &&
          identity(entry.id) &&
          Number.isSafeInteger(entry.floor) &&
          counter(entry.index) &&
          entry.index < 1000000 &&
          Object.keys(entry).length === 3 &&
          Object.keys(entry).every((key) => ['id', 'floor', 'index'].includes(key)),
      ) &&
        unique(record.timedItems.map((entry) => entry.id)) &&
        unique(record.timedItems.map((entry) => `${entry.floor}:${entry.index}`)),
      'invalid private water timer list',
    );
    const items = new Map(record.items.map((entry) => [entry.唯一标识符串, entry]));
    for (const entry of record.timedItems) {
      const itemRecord = items.get(entry.id),
        itemData = itemRecord?.配置?.数据,
        mute = itemData?.静默回合;
      check(record.inventory?.includes(entry.id), 'private water timer item is not in inventory');
      check(
        object(itemData) && (!Object.hasOwn(itemData, '静默回合') || (counter(mute) && mute <= 30)),
        'private water timer has invalid mute metadata',
      );
    }
  }
  check(ids(record.inventory) && ids(record.pets), 'invalid inventory or pet IDs');
  const all = new Set(record.items.map((entry) => entry.唯一标识符串));
  const memberships = [...record.inventory, ...record.pets, ...fusionRoots];
  check(
    memberships.length === all.size && unique(memberships) && memberships.every((id) => all.has(id)),
    fusionRoots.length
      ? 'private items must have exactly one inventory/deployment/fusion membership'
      : 'private items must have exactly one inventory/deployment membership',
  );
  check(
    list(
      record.equipment,
      (entry) =>
        object(entry) && counter(entry.slot) && entry.slot > 0 && record.inventory.includes(entry.id),
    ) &&
      unique(record.equipment.map((entry) => entry.slot)) &&
      unique(record.equipment.map((entry) => entry.id)),
    'invalid equipment membership',
  );
  check(
    record.equipment.every(
      (entry) =>
        entry.slot <= Math.max(state.equipmentCapacity, state.equipmentPageSize * state.equipmentPageLimit),
    ),
    'equipment slot exceeds capacity',
  );
  check(
    list(record.statuses, status) && unique(record.statuses.map((entry) => entry.类型)),
    'invalid or duplicate player status',
  );
  check(
    list(record.petStatuses, (entry) => status(entry) && all.has(entry.pet)) &&
      unique(record.petStatuses.map((entry) => entry.pet)),
    'invalid or duplicate pet status',
  );
  check(
    list(
      record.petState,
      (entry) =>
        object(entry) &&
        all.has(entry.id) &&
        typeof entry.returning === 'boolean' &&
        reference(entry.damageSource),
    ) && unique(record.petState.map((entry) => entry.id)),
    'invalid pet state',
  );
}

function validateFloor(key, floor) {
  check(
    String(Number(key)) === key && Number.isSafeInteger(Number(key)) && object(floor),
    'invalid floor number',
  );
  const grid = floor.序列化地牢格子,
    size = grid?.length;
  check(
    Array.isArray(grid) &&
      size > 0 &&
      size <= 512 &&
      grid.every((row) => list(row, object) && row.length === size),
    'invalid floor grid',
  );
  check(list(floor.序列化地上物品, item) && list(floor.序列化物品列表, item), 'invalid floor items');
  check(
    list(floor.序列化怪物列表, (m) => object(m) && typeof m.类名 === 'string' && object(m.配置)) &&
      floor.序列化怪物列表.every((m, index) => m.怪物索引 === index),
    'monster indexes must not be compacted or missing',
  );
  check(
    isTimedMonsterReferenceList(floor.计时怪物引用, floor.序列化怪物列表, floor.序列化物品列表.length),
    'invalid timed monster references',
  );
  check(
    Array.isArray(floor.房间列表) &&
      Array.isArray(floor.房间地图) &&
      floor.房间地图.length === size &&
      floor.房间地图.every((row) => Array.isArray(row) && row.length === size),
    'invalid rooms',
  );
  check(
    list(floor.序列化门实例, (door) => object(door) && identity(door.唯一标识符串) && point(door.所在位置)) &&
      unique(floor.序列化门实例.map((door) => door.唯一标识符串)),
    'invalid doors',
  );
  const records = checkpointItemRecords(floor);
  const stairSources = new Map(
    floor.序列化地上物品
      .filter((record) => record.类名 === 'Object' && record.配置.类型 === '楼梯')
      .map((record) => [record.唯一标识符串, record]),
  );
  for (const [y, row] of grid.entries())
    for (const [x, cell] of row.entries()) {
      if (cell.关联物品标识 != null) {
        const stair = stairSources.get(cell.关联物品标识);
        // A per-cell custom stair remains a floor placeholder, not a true item/inventory root.
        const customStair =
          [6, 7].includes(cell.类型) &&
          stair &&
          cell.关联物品标识 === customMapStairIdentity(cell.类型, Number(key), x, y) &&
          stair.配置.x === x &&
          stair.配置.y === y &&
          stair.配置.能否拾起 === false &&
          stair.配置.是否正常物品 === false;
        check(records.has(cell.关联物品标识) || customStair, 'unresolved floor item');
      }
      if (cell.关联怪物索引 != null)
        check(
          counter(cell.关联怪物索引) && cell.关联怪物索引 < floor.序列化怪物列表.length,
          'unresolved floor monster',
        );
    }
  return records;
}

export function readHostCheckpoint(serialized) {
  check(
    typeof serialized === 'string' && serialized.length <= 64 * 1024 * 1024,
    'expected bounded JSON text',
  );
  const saved = JSON.parse(serialized);
  checkPlainData(saved);
  check(
    object(saved) &&
      saved.format === HOST_CHECKPOINT_FORMAT &&
      [1, 2, 3, 4, 5, 6, 7, 8].includes(saved.version),
    'unsupported format or version',
  );
  check(
    [4, 5, 6, 7, 8].includes(saved.version)
      ? object(saved.execution) && validateHostSeedPlantsShape(saved.execution.seedPlants)
      : !object(saved.execution) || !Object.hasOwn(saved.execution, 'seedPlants'),
    'seed plant execution requires checkpoint v4',
  );
  check(
    [5, 6, 7, 8].includes(saved.version)
      ? object(saved.execution) && validateHostChargedPlantsShape(saved.execution.chargedPlants)
      : !object(saved.execution) || !Object.hasOwn(saved.execution, 'chargedPlants'),
    'charged plant execution requires checkpoint v5',
  );
  check(
    [6, 7, 8].includes(saved.version)
      ? object(saved.execution) && validateHostTrackingWindShape(saved.execution.trackingWind)
      : !object(saved.execution) || !Object.hasOwn(saved.execution, 'trackingWind'),
    'tracking wind execution requires checkpoint v6',
  );
  const game = saved.game;
  check(
    object(game) && Number.isSafeInteger(game.当前层数) && object(game.所有地牢层数据),
    'missing native game world',
  );
  const floors = Object.entries(game.所有地牢层数据);
  check(
    floors.length > 0 && floors.length <= 256 && game.所有地牢层数据[game.当前层数],
    'current floor is missing',
  );
  const worldItems = new Map();
  for (const [key, floor] of floors)
    for (const [id, record] of validateFloor(key, floor)) {
      check(!worldItems.has(id), `item appears on multiple floors: ${id}`);
      worldItems.set(id, record);
    }
  check(
    object(game.自定义全局设置) &&
      object(game.自定义游戏设置) &&
      object(game.UI) &&
      object(game.教程) &&
      object(game.游戏统计),
    'incomplete native session',
  );
  if (game.联机开局配置 !== undefined && game.联机开局配置 !== null) {
    const setup = game.联机开局配置;
    check(isGameSetup(setup), 'invalid multiplayer game setup');
    check(
      setup.seed === game.当前游戏种子 &&
        Object.keys(setup.settings).every((key) => setup.settings[key] === game.自定义游戏设置[key]),
      'multiplayer game setup does not match the saved seed and rules',
    );
  }
  if (game.联机自制地图 !== undefined && game.联机自制地图 !== null) {
    check(
      isCustomMapSummary(game.联机自制地图) &&
        isCustomMapPlayerDefaults(game.联机自制地图玩家) &&
        saved.execution?.customLevel === true &&
        game.联机开局配置 == null,
      'invalid server custom map provenance',
    );
  } else check(game.联机自制地图玩家 == null, 'custom map player defaults without provenance');
  if (game.配方信息 !== undefined) {
    check(
      object(game.配方信息) &&
        Object.keys(game.配方信息).every((key) => ['程序生成配方列表', '已发现的程序生成配方'].includes(key)),
      'invalid recipe session',
    );
    try {
      readRecipeList(game.配方信息.程序生成配方列表 ?? []);
      readRecipeList(game.配方信息.已发现的程序生成配方 ?? [], { uniqueDescriptions: true });
    } catch {
      check(false, 'invalid shared recipe knowledge');
    }
  }
  check(
    ((!game.生存挑战激活 &&
      (!game.序列化生存挑战备份单元格 ||
        (Array.isArray(game.序列化生存挑战备份单元格) && !game.序列化生存挑战备份单元格.length))) ||
      ([3, 4, 5, 6, 7, 8].includes(saved.version) && saved.interactions?.version === 8)) &&
      (!game.编辑器状态数据 || !Object.keys(game.编辑器状态数据).length) &&
      !game.UI.激活卷轴列表?.length,
    'busy survival/editor/scroll checkpoint',
  );
  check(
    actorId(saved.localId) &&
      Array.isArray(saved.actors) &&
      saved.actors.length <= 64 &&
      (saved.version === 1
        ? saved.actors.length > 0 && saved.actors[0]?.id === saved.localId
        : object(saved.engine) &&
          ['observer', 'player'].includes(saved.engine.role) &&
          object(saved.engine.actor) &&
          saved.engine.actor.id === saved.localId) &&
      saved.actors.every(object),
    'invalid actor roster',
  );
  const actors = checkpointActorRecords(saved);
  check(
    actors.every((actor) =>
      saved.version >= 7 ? Array.isArray(actor.activeScrolls) : actor.activeScrolls === undefined,
    ),
    'active scroll records require checkpoint v7',
  );
  check(
    actors.every((actor) =>
      saved.version >= 8 ? Array.isArray(actor.timedItems) : actor.timedItems === undefined,
    ),
    'private water timers require checkpoint v8',
  );
  const privateWaterTimerRecords = actors.flatMap((actor) =>
      (actor.timedItems ?? []).map((entry) => ({ actor, ...entry })),
    ),
    timerIndexes = privateWaterTimerRecords.map((entry) => `${entry.floor}:${entry.index}`),
    timersByFloor = new Map();
  for (const entry of privateWaterTimerRecords) {
    const list = timersByFloor.get(entry.floor) ?? [];
    list.push(entry);
    timersByFloor.set(entry.floor, list);
  }
  check(
    unique(timerIndexes) &&
      [...timersByFloor].every(([floor, entries]) => {
        const data = game.所有地牢层数据[floor];
        return (
          data &&
          entries.every(
            (entry) =>
              entry.index < data.序列化物品列表.length + (data.计时怪物引用?.length ?? 0) + entries.length,
          )
        );
      }),
    'invalid private water timer positions',
  );
  check(unique(actors.map((actor) => actor.id)), 'duplicate engine/body identity');
  const size = game.所有地牢层数据[game.当前层数].序列化地牢格子.length;
  const owners = new Map(),
    records = new Map(worldItems),
    carriedAliases = checkpointCarriedNpcAliases(saved),
    fusionRoots = checkpointFusionRoots(saved),
    actorIds = new Set(actors.map((entry) => entry.id)),
    bodyIds = new Set(
      actors
        .filter((entry) => !checkpointEngineIsObserver(saved) || entry.id !== saved.localId)
        .map((entry) => entry.id),
    );
  check(bodyIds.size <= 64, 'physical body roster exceeds checkpoint capacity');
  for (const actor of actors) {
    validateActor(
      actor,
      size,
      actor.id === saved.localId && saved.execution?.gameState === '死亡界面' && actor.downed,
      [3, 4, 5, 6, 7, 8].includes(saved.version),
      fusionRoots.get(actor.id)?.ids ?? [],
    );
    // A pet can stay behind. Validate against its own floor before a save is
    // published, so a missing floor or invalid cell cannot strand the next boot.
    if (actor.pets.length) {
      const deployed = new Set(actor.pets);
      for (const record of actor.items) {
        if (!deployed.has(record.唯一标识符串)) continue;
        const pet = record.配置;
        const floor = pet.层数;
        check(
          pet.是否已放置 === true && Number.isSafeInteger(floor) && Object.hasOwn(game.所有地牢层数据, floor),
          'invalid deployed pet floor',
        );
        const grid = game.所有地牢层数据[floor].序列化地牢格子;
        check(point(pet) && pet.y < grid.length && pet.x < grid[pet.y].length, 'pet outside saved floor');
      }
    }
    for (const point of actor.teleportPoints ?? []) {
      const grid = game.所有地牢层数据[point.层数]?.序列化地牢格子;
      check(grid && point.x < grid.length && point.y < grid.length, 'teleport point outside saved floor');
    }
    for (const [id, record] of checkpointItemRecords(actor.items)) {
      const alias = carriedAliases.get(id);
      check(
        !records.has(id) ||
          (worldItems.has(id) &&
            !owners.has(id) &&
            alias?.actorId === actor.id &&
            actor.inventory.includes(id) &&
            checkpointRecordKey(records.get(id)) === checkpointRecordKey(record)),
        `private item has another owner or world location: ${id}`,
      );
      owners.set(id, actor.id);
      records.set(id, record);
    }
  }
  const local = checkpointEngineActor(saved),
    localItems = new Map(local.items.map((item) => [item.唯一标识符串, item]));
  check(
    saved.version < 7 ||
      checkpointRecordKey(game.UI.激活卷轴列表 ?? []) === checkpointRecordKey(local.activeScrolls),
    'native active scroll list disagrees with actor roster',
  );
  check(
    local.teleportPoints === undefined ||
      checkpointRecordKey(game.传送点列表 ?? []) === checkpointRecordKey(local.teleportPoints),
    'native local teleport points disagree with roster',
  );
  check(
    object(game.玩家) &&
      checkpointRecordKey(game.玩家.属性) === checkpointRecordKey(local.state.attributes) &&
      game.玩家.x === local.state.position.x &&
      game.玩家.y === local.state.position.y,
    'native local player disagrees with roster',
  );
  for (const [list, ids] of [
    [game.玩家.背包, local.inventory],
    [game.当前出战宠物列表, local.pets],
  ])
    check(
      Array.isArray(list) &&
        list.length === ids.length &&
        list.every(
          (item, index) =>
            item.唯一标识符串 === ids[index] &&
            checkpointRecordKey(item) === checkpointRecordKey(localItems.get(ids[index])),
        ),
      'native local inventory disagrees with roster',
    );
  check(
    checkpointRecordKey(game.玩家.装备) ===
      checkpointRecordKey(local.equipment.map(({ slot, id }) => ({ 槽位: slot, 唯一标识符串: id }))),
    'native local equipment disagrees with roster',
  );
  check(
    list(
      saved.sources,
      (entry) =>
        object(entry) && (entry.ownerId === null || actorIds.has(entry.ownerId)) && item(entry.record),
    ),
    'invalid retained sources',
  );
  for (const entry of saved.sources) {
    const id = entry.record.唯一标识符串;
    check(!records.has(id), 'duplicate retained source');
    owners.set(id, entry.ownerId);
    records.set(id, entry.record);
  }
  const supportsGiantParts =
    [3, 4, 5, 6, 7, 8].includes(saved.version) &&
    saved.interactions.version === 8 &&
    saved.interactions.survival.version === 2;
  const monsterRef = (ref) => {
    if (!object(ref) || !Number.isSafeInteger(ref.floor) || !counter(ref.index)) return false;
    const head = game.所有地牢层数据[ref.floor]?.序列化怪物列表[ref.index];
    if (!head) return false;
    // Ownership callers need the validated head's class/configuration, not a boolean.
    if (ref.partIndex === undefined) return head;
    return (
      supportsGiantParts &&
      counter(ref.partIndex) &&
      ref.partIndex < 3 &&
      head.类名 === '巨人怪物' &&
      object(head.配置) &&
      point(head.配置) &&
      head.配置.x + (ref.partIndex === 0 || ref.partIndex === 2 ? 1 : 0) <
        game.所有地牢层数据[ref.floor].序列化地牢格子.length &&
      head.配置.y + (ref.partIndex === 1 || ref.partIndex === 2 ? 1 : 0) <
        game.所有地牢层数据[ref.floor].序列化地牢格子.length
    );
  };
  const monsterState = (entry) =>
    object(entry) &&
    (entry.status === null
      ? entry.ownerId === null
      : status(entry.status) &&
        (entry.status.worldSnare
          ? [3, 4, 5, 6, 7, 8].includes(saved.version) && entry.ownerId === null
          : bodyIds.has(entry.ownerId) ||
            (supportsGiantParts &&
              checkpointEngineIsObserver(saved) &&
              entry.ownerId === checkpointEngineActor(saved).id &&
              game.所有地牢层数据[entry.floor]?.序列化怪物列表[entry.index]?.类名 === '巨人怪物')) &&
        entry.status.source?.kind !== 'corrosion-source') &&
    reference(entry.target) &&
    reference(entry.hatred) &&
    counter(entry.actions);
  const liveMercenary = (unit) =>
    object(unit) &&
    unit.类名 === '佣兵单位' &&
    object(unit.配置) &&
    counter(unit.配置.生命周期) &&
    unit.配置.生命周期 > 0 &&
    unit.配置.生命周期 <= 999999 &&
    counter(unit.配置.跟随层数) &&
    unit.配置.跟随层数 <= 3 &&
    Number.isFinite(unit.配置.当前生命值) &&
    unit.配置.当前生命值 > 0;
  check(saved.version !== 1 || saved.mercenaries === undefined, 'v1 cannot carry v2 mercenary records');
  const mercenaries = saved.version === 1 ? [] : saved.mercenaries;
  check(
    list(
      mercenaries,
      (entry) =>
        object(entry) &&
        mercenaryId(entry.id) &&
        bodyIds.has(entry.ownerId) &&
        entry.ownerId !== saved.localId &&
        (entry.phase === 'active'
          ? monsterRef(entry.ref) &&
            liveMercenary(monsterRef(entry.ref)) &&
            entry.ref.floor === game.当前层数 &&
            Object.keys(entry).every((key) => ['id', 'ownerId', 'phase', 'ref'].includes(key))
          : entry.phase === 'arrival' &&
            liveMercenary(entry.unit) &&
            entry.unit.怪物索引 === 0 &&
            entry.unit.状态效果 === null &&
            monsterState(entry.state) &&
            object(entry.travel) &&
            Object.keys(entry.travel).length === 3 &&
            Object.keys(entry.travel).every((key) =>
              ['fromFloor', 'toFloor', 'remainingDelayMs'].includes(key),
            ) &&
            Number.isSafeInteger(entry.travel.fromFloor) &&
            game.所有地牢层数据[entry.travel.fromFloor] &&
            entry.travel.toFloor === game.当前层数 &&
            entry.travel.fromFloor !== entry.travel.toFloor &&
            Number.isFinite(entry.travel.remainingDelayMs) &&
            entry.travel.remainingDelayMs >= 0 &&
            entry.travel.remainingDelayMs <= 500 &&
            Object.keys(entry).every((key) =>
              ['id', 'ownerId', 'phase', 'unit', 'state', 'travel'].includes(key),
            )),
    ) &&
      mercenaries.length <= 128 &&
      unique(mercenaries.map((entry) => entry.id)),
    'invalid mercenary execution graph',
  );
  const mercenaryIds = new Set(mercenaries.map((entry) => entry.id));
  const activeMercenaries = mercenaries.filter((entry) => entry.phase === 'active');
  check(
    unique(activeMercenaries.map((entry) => `${entry.ref.floor}:${entry.ref.index}`)),
    'duplicate active mercenary',
  );
  for (const entry of activeMercenaries) {
    const unit = monsterRef(entry.ref),
      grid = game.所有地牢层数据[entry.ref.floor].序列化地牢格子;
    const arena =
      [3, 4, 5, 6, 7, 8].includes(saved.version) && saved.interactions?.version === 8
        ? saved.interactions.survival?.arena
        : null;
    const paused =
      arena?.floor === entry.ref.floor &&
      Array.isArray(arena.backups) &&
      arena.backups.some(
        (backup) =>
          backup.monsterIndex === entry.ref.index && backup.x === unit.配置.x && backup.y === unit.配置.y,
      );
    check(
      point(unit.配置) &&
        (paused
          ? grid[unit.配置.y]?.[unit.配置.x]?.关联怪物索引 == null
          : grid[unit.配置.y]?.[unit.配置.x]?.关联怪物索引 === entry.ref.index) &&
        grid.reduce(
          (total, row) => total + row.filter((cell) => cell.关联怪物索引 === entry.ref.index).length,
          0,
        ) === (paused ? 0 : 1),
      'active mercenary must occupy exactly one saved cell',
    );
  }
  for (const id of bodyIds)
    check(
      mercenaries.filter((entry) => entry.ownerId === id).length <= 20,
      'mercenary owner capacity exceeded',
    );
  for (const entry of mercenaries.filter((entry) => entry.phase === 'arrival')) {
    const prior = game.所有地牢层数据[entry.travel.fromFloor],
      previousSize = prior.序列化地牢格子.length;
    check(
      point(entry.unit.配置) && entry.unit.配置.x < previousSize && entry.unit.配置.y < previousSize,
      'detached mercenary outside departure floor',
    );
    check(
      entry.state.status?.armorCharges === undefined,
      'mercenary cannot have player armor charge receipts',
    );
    for (const [id, record] of checkpointItemRecords(entry.unit)) {
      check(!records.has(id), 'detached mercenary item already has an owner or location');
      records.set(id, record);
    }
  }
  check(
    list(
      saved.summons,
      (entry) =>
        monsterRef(entry) &&
        bodyIds.has(entry.ownerId) &&
        entry.floor === game.当前层数 &&
        monsterRef(entry).类名 === '骷髅仆从',
    ) && unique(saved.summons.map((s) => `${s.floor}:${s.index}`)),
    'invalid summon ownership',
  );
  const summons = new Map(saved.summons.map((s) => [`${s.floor}:${s.index}`, s]));
  const activeMercenaryRefs = new Set(
    activeMercenaries.map((entry) => `${entry.ref.floor}:${entry.ref.index}`),
  );
  // This pure proof precedes the native-class gate; a name alone never admits a head.
  // Legacy roots still scan the complete data tree and refuse a bare wind source.
  const trackingWind = readHostTrackingWind(saved, { actors }),
    windRefs = new Set(trackingWind.missiles.map(({ floor, index }) => `${floor}:${index}`));
  for (const [floor, value] of floors)
    for (const monster of value.序列化怪物列表) {
      check(monster.类名 !== '魔力远射植物', 'unsupported pending summon');
      if (monster.类名 === '追踪风弹弹头')
        check(windRefs.has(`${floor}:${monster.怪物索引}`), 'wind has no complete execution receipt');
      if (monster.类名 === '骷髅仆从')
        check(
          summons.has(`${floor}:${monster.怪物索引}`) && monster.配置.生命周期 > 0,
          'unowned or expired skeleton',
        );
      if (monster.类名 === '佣兵单位')
        check(
          activeMercenaryRefs.has(`${floor}:${monster.怪物索引}`) && liveMercenary(monster),
          'unowned or expired mercenary',
        );
    }
  check(
    list(saved.monsters, (entry) => monsterRef(entry) && monsterState(entry)) &&
      unique(
        saved.monsters.map(
          (s) => `${s.floor}:${s.index}:${s.partIndex === undefined ? 'head' : s.partIndex}`,
        ),
      ) &&
      saved.monsters.length ===
        floors.reduce(
          (sum, [, floor]) =>
            sum +
            floor.序列化怪物列表.reduce(
              (count, monster) => count + 1 + (supportsGiantParts && monster.类名 === '巨人怪物' ? 3 : 0),
              0,
            ),
          0,
        ),
    'incomplete monster state',
  );
  const refs = [
    ...saved.monsters.flatMap((m) => [m.target, m.hatred, m.status?.source ?? null]),
    ...mercenaries
      .filter((entry) => entry.phase === 'arrival')
      .flatMap(({ state }) => [state.target, state.hatred, state.status?.source ?? null]),
    ...actors.flatMap((a) =>
      [...a.statuses, ...a.petStatuses].map((s) => s.source).concat(a.petState.map((p) => p.damageSource)),
    ),
  ];
  for (const ref of refs)
    if (ref) {
      if (ref.kind === 'item') check(records.has(ref.id), 'unresolved status/item source');
      if (ref.kind === 'actor') check(actorIds.has(ref.id), 'unresolved actor reference');
      if (ref.kind === 'monster') check(monsterRef(ref), 'unresolved monster reference');
      if (ref.kind === 'mercenary') check(mercenaryIds.has(ref.id), 'unresolved mercenary reference');
    }
  const retainedCorrosion = new Map();
  for (const actor of actors) {
    for (const entry of [...actor.statuses, ...actor.petStatuses]) {
      check(entry.worldSnare === undefined, 'world snare cannot target a player or pet');
      const source = entry.source;
      if (source?.kind !== 'corrosion-source') continue;
      check(
        [3, 4, 5, 6, 7, 8].includes(saved.version) && source.ownerId === actor.id && bodyIds.has(actor.id),
        'corrosion source has no matching real body',
      );
      const old = retainedCorrosion.get(source.id);
      check(
        !old || checkpointRecordKey(old) === checkpointRecordKey(source),
        'conflicting corrosion source identity',
      );
      retainedCorrosion.set(source.id, source);
    }
  }
  const snares = [
    ...saved.monsters,
    ...mercenaries.filter((entry) => entry.phase === 'arrival').map((entry) => entry.state),
  ].filter((entry) => entry.status?.worldSnare);
  for (const entry of snares) {
    const proof = entry.status.worldSnare,
      source = records.get(proof.sourceId),
      origin = game.所有地牢层数据[proof.floor];
    check(
      source?.类名 === '渔网陷阱' &&
        owners.get(proof.sourceId) === null &&
        !worldItems.has(proof.sourceId) &&
        source.配置.x === proof.x &&
        source.配置.y === proof.y &&
        origin?.序列化地牢格子[proof.y]?.[proof.x] &&
        source.配置.数据?.牵制回合 === entry.status.持续时间,
      'world snare lacks its consumed original trap source',
    );
  }
  for (const actor of actors) {
    check(
      actor.petStatuses.every((entry) => entry.armorCharges === undefined),
      'pet cannot have player armor charge receipts',
    );
    for (const entry of actor.statuses)
      for (const charge of entry.armorCharges ?? [])
        check(
          charge.source === null || records.get(charge.source)?.类名 === '引雷针护符',
          'unresolved or invalid armor charge source',
        );
  }
  check(
    saved.monsters.every((entry) => entry.status?.armorCharges === undefined),
    'monster cannot have player armor charge receipts',
  );
  check(
    object(saved.execution) &&
      counter(saved.execution.randomState) &&
      ['游戏中', '死亡界面'].includes(saved.execution.gameState) &&
      typeof saved.execution.customLevel === 'boolean' &&
      counter(saved.execution.skipMonsterTurns),
    'invalid execution state',
  );
  readHostInteractions(saved, { actors, items: records, owners, worldItems, recordKey: checkpointRecordKey });
  readHostSeedPlants(saved, { actors, items: records, owners, worldItems, recordKey: checkpointRecordKey });
  readHostChargedPlants(saved, {
    actors,
    items: records,
    owners,
    worldItems,
    recordKey: checkpointRecordKey,
  });
  return saved;
}
