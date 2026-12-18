// A checkpoint leaf is a DATA receipt, never a seed, timer, status or actor capability.
// Native constructors and lifetime bindings belong to the disposable host candidate.
import { validateHostSurvivalShape, readHostSurvival } from './host-survival.js';

const MAX_GRID_SIZE = 512;
const MAX_RECORDS = 262144;
const MAX_TREE_NODES = 4000000;
const MAX_TREE_DEPTH = 64;
const kinds = new Set(['护卫植物', '远射植物', '荆棘丛']);
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const coordinate = (value) => counter(value) && value < MAX_GRID_SIZE;
const text = (value) => typeof value === 'string' && value.length > 0 && value.length <= 256;
const actorId = (value) => text(value) && value.trim().length > 0;
const itemId = (value) => text(value) && value.startsWith('Symbol(') && value.endsWith(')');
const object = (value) => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

function shape(value, keys) {
  if (!object(value)) return false;
  const descriptors = Object.getOwnPropertyDescriptors(value);
  return (
    Reflect.ownKeys(descriptors).length === keys.length &&
    keys.every((key) => {
      const descriptor = descriptors[key];
      return descriptor && Object.hasOwn(descriptor, 'value') && descriptor.enumerable;
    })
  );
}

function array(value, maximum, test = () => true) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) return false;
  const descriptors = Object.getOwnPropertyDescriptors(value),
    length = descriptors.length?.value;
  if (!counter(length) || length > maximum || Reflect.ownKeys(descriptors).length !== length + 1)
    return false;
  for (let index = 0; index < length; index++) {
    const descriptor = descriptors[index];
    if (
      !descriptor ||
      !Object.hasOwn(descriptor, 'value') ||
      !descriptor.enumerable ||
      !test(descriptor.value)
    )
      return false;
  }
  return true;
}

const targetKey = (target) =>
  `${target.floor}:${target.index}:${target.partIndex === undefined ? 'head' : target.partIndex}`;

function plantShape(value) {
  return (
    shape(value, ['id', 'kind', 'actorId', 'itemOwnerId', 'floor', 'x', 'y', 'phase', 'thornTriggered']) &&
    itemId(value.id) &&
    kinds.has(value.kind) &&
    actorId(value.actorId) &&
    (value.itemOwnerId === null || (actorId(value.itemOwnerId) && value.itemOwnerId === value.actorId)) &&
    Number.isSafeInteger(value.floor) &&
    coordinate(value.x) &&
    coordinate(value.y) &&
    ['active', 'paused', 'stashed'].includes(value.phase) &&
    (value.kind === '荆棘丛' ? typeof value.thornTriggered === 'boolean' : value.thornTriggered === null)
  );
}

function originShape(value) {
  if (!shape(value, ['plantId', 'target']) || !itemId(value.plantId)) return false;
  const target = value.target;
  return (
    object(target) &&
    shape(target, ['kind', 'floor', 'index', ...(Object.hasOwn(target, 'partIndex') ? ['partIndex'] : [])]) &&
    target.kind === 'monster' &&
    Number.isSafeInteger(target.floor) &&
    counter(target.index) &&
    (!Object.hasOwn(target, 'partIndex') || (counter(target.partIndex) && target.partIndex < 3))
  );
}

/** Closed, dense and bounded wire shape. No getter, native object or unknown version is accepted. */
export function validateHostSeedPlantsShape(data) {
  try {
    if (
      !shape(data, ['version', 'plants', 'statusOrigins']) ||
      data.version !== 1 ||
      !array(data.plants, MAX_RECORDS, plantShape) ||
      !array(data.statusOrigins, MAX_RECORDS, originShape)
    )
      return false;
    const plants = new Map(),
      targets = new Set();
    for (const plant of data.plants) {
      if (plants.has(plant.id)) return false;
      plants.set(plant.id, plant);
    }
    for (const origin of data.statusOrigins) {
      const plant = plants.get(origin.plantId),
        key = targetKey(origin.target);
      if (
        !plant ||
        plant.kind !== '荆棘丛' ||
        plant.thornTriggered !== true ||
        plant.floor !== origin.target.floor ||
        targets.has(key)
      )
        return false;
      targets.add(key);
    }
    return true;
  } catch {
    return false;
  }
}

const check = (condition, message) => {
  if (!condition)
    throw Object.assign(new TypeError('Host checkpoint: seed plants ' + message), {
      code: 'CHECKPOINT_SEED_PLANTS_DATA',
    });
};

function plantData(record, plant) {
  if (
    !shape(record, ['类名', '唯一标识符串', '配置']) ||
    record.类名 !== plant.kind ||
    record.唯一标识符串 !== plant.id ||
    !object(record.配置)
  )
    return false;
  const configuration = record.配置,
    data = configuration.数据,
    nonnegative = (key) => Number.isFinite(data[key]) && data[key] >= 0;
  if (
    configuration.能否拾起 !== false ||
    configuration.是否正常物品 !== false ||
    configuration.x !== plant.x ||
    configuration.y !== plant.y ||
    (configuration.层数 != null && configuration.层数 !== plant.floor) ||
    !object(data) ||
    !Number.isSafeInteger(data.倒计时)
  )
    return false;
  if (plant.kind === '荆棘丛')
    return (
      configuration.发挥效果 === plant.thornTriggered &&
      counter(data.爆炸时间) &&
      nonnegative('伤害') &&
      Number.isFinite(data.减速概率) &&
      data.减速概率 >= 0 &&
      data.减速概率 <= 1 &&
      counter(data.减速回合)
    );
  // Original turns can leave durability at zero, or negative while cooldown is still running.
  // A never-triggered thorn may likewise retain a negative countdown; neither is repaired here.
  return (
    data.倒计时 === -1 &&
    data.爆炸时间 === -1 &&
    nonnegative('攻击力') &&
    Number.isFinite(data.耐久) &&
    nonnegative('原耐久') &&
    counter(data.冷却) &&
    counter(data.冷却剩余) &&
    (plant.kind !== '远射植物' || counter(data.攻击范围))
  );
}

/** Validate execution receipts against the complete inert item/floor/body/status graph.
 * Returns the unchanged v1 leaf (or a fresh inactive leaf for pre-v4 checkpoints).
 * Existing item-owner Maps retain their string-ID keys and are never modified.
 */
export function readHostSeedPlants(saved, { actors, items, owners, worldItems, recordKey } = {}) {
  check(object(saved) && [1, 2, 3, 4, 5, 6, 7, 8].includes(saved.version), 'unsupported checkpoint version');
  if (![4, 5, 6, 7, 8].includes(saved.version)) {
    check(
      !object(saved.execution) || !Object.hasOwn(saved.execution, 'seedPlants'),
      'old checkpoints cannot carry seed execution',
    );
    return { version: 1, plants: [], statusOrigins: [] };
  }
  const data = saved.execution?.seedPlants;
  check(validateHostSeedPlantsShape(data), 'invalid shape');
  check(
    object(saved.game) &&
      object(saved.game.所有地牢层数据) &&
      Number.isSafeInteger(saved.game.当前层数) &&
      array(actors, 65, (actor) => object(actor) && actorId(actor.id)) &&
      new Set(actors.map((actor) => actor.id)).size === actors.length &&
      items instanceof Map &&
      owners instanceof Map &&
      worldItems instanceof Map &&
      typeof recordKey === 'function',
    'invalid saved graph context',
  );
  const game = saved.game,
    floors = game.所有地牢层数据,
    bodyIds = new Set(
      actors
        .filter((actor) => saved.engine?.role !== 'observer' || actor.id !== saved.localId)
        .map((actor) => actor.id),
    ),
    plants = new Map(data.plants.map((plant) => [plant.id, plant])),
    counts = new Map(),
    ground = new Map(),
    timers = new Map(),
    cells = new Map(),
    backups = new Map(),
    privateMemberships = new Set();
  let nodes = 0;
  const countRecords = (root) => {
    const pending = [[root, 0]];
    while (pending.length) {
      const [value, depth] = pending.pop();
      check(++nodes <= MAX_TREE_NODES && depth <= MAX_TREE_DEPTH, 'item graph exceeds inert tree limits');
      if (value === null || typeof value === 'string' || typeof value === 'boolean') continue;
      if (typeof value === 'number') {
        check(Number.isFinite(value), 'non-finite item graph');
        continue;
      }
      check(
        Array.isArray(value) ? Object.getPrototypeOf(value) === Array.prototype : object(value),
        'item graph is not plain data',
      );
      const descriptors = Object.getOwnPropertyDescriptors(value);
      for (const key of Reflect.ownKeys(descriptors)) {
        const descriptor = descriptors[key];
        check(
          typeof key === 'string' &&
            Object.hasOwn(descriptor, 'value') &&
            !['__proto__', 'prototype', 'constructor'].includes(key),
          'unsafe item graph property',
        );
        if (Array.isArray(value) && key === 'length') continue;
        check(descriptor.enumerable, 'hidden item graph property');
        pending.push([descriptor.value, depth + 1]);
      }
      if (typeof value.类名 === 'string' && object(value.配置) && plants.has(value.唯一标识符串))
        counts.set(value.唯一标识符串, (counts.get(value.唯一标识符串) ?? 0) + 1);
    }
  };
  // One linear index over every cached floor proves shared ground/timer records without
  // compacting their original order, and detects embedded/drop aliases of the same UID.
  countRecords(floors);
  check(
    Object.keys(floors).length > 0 && Object.keys(floors).length <= 256 && floors[game.当前层数],
    'current floor is missing',
  );
  const add = (table, id, value) => {
    const entries = table.get(id) ?? [];
    entries.push(value);
    table.set(id, entries);
  };
  for (const [number, floor] of Object.entries(floors)) {
    const grid = floor.序列化地牢格子,
      size = grid?.length;
    check(
      String(Number(number)) === number &&
        Number.isSafeInteger(Number(number)) &&
        object(floor) &&
        counter(size) &&
        size > 0 &&
        size <= MAX_GRID_SIZE &&
        array(grid, MAX_GRID_SIZE, (row) => array(row, MAX_GRID_SIZE, object) && row.length === size) &&
        array(floor.序列化地上物品, MAX_TREE_NODES, object) &&
        array(floor.序列化物品列表, MAX_TREE_NODES, object) &&
        array(floor.序列化怪物列表, MAX_TREE_NODES, object),
      'floor graph is incomplete',
    );
    for (const [records, table] of [
      [floor.序列化地上物品, ground],
      [floor.序列化物品列表, timers],
    ])
      for (const record of records) {
        if (kinds.has(record.类名))
          check(plants.has(record.唯一标识符串), 'deployed native source has no execution receipt');
        if (plants.has(record.唯一标识符串))
          add(table, record.唯一标识符串, { floor: Number(number), record });
      }
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const id = grid[y][x].关联物品标识;
        if (plants.has(id)) add(cells, id, { floor: Number(number), x, y });
      }
  }
  countRecords(actors);
  for (const actor of actors) {
    check(
      array(actor.items, MAX_TREE_NODES, object) &&
        Array.isArray(actor.inventory) &&
        Array.isArray(actor.pets) &&
        Array.isArray(actor.equipment),
      'private body graph is incomplete',
    );
    for (const id of [...actor.inventory, ...actor.pets]) privateMemberships.add(id);
    for (const entry of actor.equipment) privateMemberships.add(entry.id);
  }
  check(array(saved.sources, MAX_TREE_NODES, object), 'retained source graph is incomplete');
  countRecords(saved.sources);
  if (game.所有传送门 !== undefined) countRecords(game.所有传送门);
  for (const entry of saved.mercenaries ?? []) if (entry.phase === 'arrival') countRecords(entry.unit);
  check(array(saved.monsters, MAX_TREE_NODES, object), 'monster state graph is incomplete');
  countRecords(saved.monsters);

  const survival = saved.interactions?.version === 8 ? saved.interactions.survival : null;
  if (survival !== null) {
    check(validateHostSurvivalShape(survival), 'survival backup graph is invalid');
    if (survival.arena)
      for (const backup of [...survival.arena.backups, ...(survival.arena.extraBackups ?? [])])
        if (backup.itemId !== null) add(backups, backup.itemId, { floor: survival.arena.floor, backup });
  }
  if (data.plants.some((plant) => plant.phase === 'stashed')) {
    check(survival !== null, 'stashed source has no native arena');
    // Standalone callers get the same genuine ring/compound/legacy proof as the root reader.
    // Shape alone, including a manually supplied extra backup, cannot grant a stash lifetime.
    readHostSurvival(survival, saved, { actors, items, owners, worldItems, recordKey });
  }
  for (const plant of data.plants) {
    const record = items.get(plant.id),
      worldRecord = worldItems.get(plant.id),
      timerEntries = timers.get(plant.id) ?? [],
      groundEntries = ground.get(plant.id) ?? [],
      locations = cells.get(plant.id) ?? [],
      hidden = backups.get(plant.id) ?? [],
      floor = floors[plant.floor],
      size = floor?.序列化地牢格子.length;
    check(
      bodyIds.has(plant.actorId) &&
        (plant.itemOwnerId === null || bodyIds.has(plant.itemOwnerId)) &&
        plantData(record, plant) &&
        worldRecord &&
        recordKey(record) === recordKey(worldRecord) &&
        !owners.has(plant.id) &&
        !privateMemberships.has(plant.id) &&
        floor &&
        plant.x < size &&
        plant.y < size,
      'source lacks its exact native item, floor or physical execution body',
    );
    check(
      timerEntries.length === 1 &&
        timerEntries[0].floor === plant.floor &&
        recordKey(timerEntries[0].record) === recordKey(record),
      'source has no unique original timer',
    );
    if (plant.phase === 'stashed') {
      const backup = hidden[0]?.backup,
        cell = floor.序列化地牢格子[plant.y][plant.x];
      check(
        plant.floor === game.当前层数 &&
          counts.get(plant.id) === 1 &&
          groundEntries.length === 0 &&
          locations.length === 0 &&
          hidden.length === 1 &&
          hidden[0].floor === plant.floor &&
          backup.x === plant.x &&
          backup.y === plant.y &&
          cell.类型 === 0 &&
          (cell.背景类型 ?? 0) === 0 &&
          cell.关联物品标识 == null &&
          cell.关联怪物索引 == null,
        'stashed source is not its unique sealed native backup',
      );
    } else {
      check(
        (plant.phase === 'active') === (plant.floor === game.当前层数) &&
          counts.get(plant.id) === 2 &&
          groundEntries.length === 1 &&
          locations.length === 1 &&
          groundEntries[0].floor === plant.floor &&
          recordKey(groundEntries[0].record) === recordKey(record) &&
          locations[0].floor === plant.floor &&
          locations[0].x === plant.x &&
          locations[0].y === plant.y &&
          hidden.length === 0,
        'source phase lacks its original unique ground and timer roots',
      );
    }
  }

  const monsterRows = new Map();
  for (const row of saved.monsters) {
    const key = targetKey(row);
    check(!monsterRows.has(key), 'monster state tuple is duplicated');
    monsterRows.set(key, row);
  }
  for (const origin of data.statusOrigins) {
    const plant = plants.get(origin.plantId),
      target = origin.target,
      floor = floors[target.floor],
      head = floor?.序列化怪物列表[target.index],
      row = monsterRows.get(targetKey(target)),
      status = row?.status,
      configuration = head?.配置;
    check(
      head &&
        head.怪物索引 === target.index &&
        row &&
        row.ownerId === plant.actorId &&
        object(status) &&
        status.类型 === '缓慢' &&
        status.图标 === '慢' &&
        status.source === null &&
        counter(status.持续时间) &&
        status.持续时间 > 0 &&
        status.持续时间 === items.get(plant.id).配置.数据.减速回合 &&
        counter(status.剩余回合) &&
        Number.isFinite(status.强度) &&
        status.强度 >= 1 &&
        status.强度 <= 5,
      'slow origin has no exact source-null native status tuple',
    );
    if (target.partIndex !== undefined)
      check(
        saved.interactions?.version === 8 &&
          saved.interactions.survival?.version === 2 &&
          head.类名 === '巨人怪物' &&
          object(configuration) &&
          coordinate(configuration.x) &&
          coordinate(configuration.y) &&
          configuration.x + (target.partIndex === 0 || target.partIndex === 2 ? 1 : 0) <
            floor.序列化地牢格子.length &&
          configuration.y + (target.partIndex === 1 || target.partIndex === 2 ? 1 : 0) <
            floor.序列化地牢格子.length,
        'slow origin is not a genuine giant child',
      );
  }
  return data;
}
