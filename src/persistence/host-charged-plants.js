// This leaf is an inert paid-cast receipt, never a wand, actor, timer or lifetime capability.
// Native constructors and source binding belong to the disposable host candidate.
import { validateHostSurvivalShape, readHostSurvival } from './host-survival.js';

const MAX_GRID_SIZE = 512;
const MAX_RECORDS = 262144;
const MAX_TREE_NODES = 4000000;
const MAX_TREE_DEPTH = 64;
const kind = '魔力远射植物';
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

function plantShape(value) {
  return (
    shape(value, ['id', 'kind', 'actorId', 'itemOwnerId', 'floor', 'x', 'y', 'phase']) &&
    itemId(value.id) &&
    value.kind === kind &&
    actorId(value.actorId) &&
    (value.itemOwnerId === null || (actorId(value.itemOwnerId) && value.itemOwnerId === value.actorId)) &&
    Number.isSafeInteger(value.floor) &&
    coordinate(value.x) &&
    coordinate(value.y) &&
    ['active', 'stashed'].includes(value.phase)
  );
}

/** Closed, dense, bounded v1 data. Phase labels alone grant no execution permission. */
export function validateHostChargedPlantsShape(data) {
  try {
    return (
      shape(data, ['version', 'plants']) &&
      data.version === 1 &&
      array(data.plants, MAX_RECORDS, plantShape) &&
      new Set(data.plants.map((plant) => plant.id)).size === data.plants.length
    );
  } catch {
    return false;
  }
}

const check = (condition, message) => {
  if (!condition)
    throw Object.assign(new TypeError('Host checkpoint: charged plants ' + message), {
      code: 'CHECKPOINT_CHARGED_PLANTS_DATA',
    });
};

function scanItemRecords(root, visit) {
  const pending = [[root, 0]];
  let nodes = 0;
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
    const descriptors = Object.getOwnPropertyDescriptors(value),
      keys = Reflect.ownKeys(descriptors);
    if (Array.isArray(value)) {
      const length = descriptors.length?.value;
      check(
        counter(length) && length <= MAX_TREE_NODES && keys.length === length + 1,
        'item graph contains a sparse or extended array',
      );
      for (let index = 0; index < length; index++)
        check(Object.hasOwn(descriptors, index), 'item graph contains a sparse array');
    }
    for (const key of keys) {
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
    if (typeof value.类名 === 'string' && object(value.配置)) visit(value);
  }
}

function plantData(record, plant) {
  if (
    !shape(record, ['类名', '唯一标识符串', '配置']) ||
    record.类名 !== kind ||
    record.唯一标识符串 !== plant.id ||
    !object(record.配置)
  )
    return false;
  const configuration = record.配置,
    data = configuration.数据;
  return (
    configuration.类型 === '植物' &&
    configuration.名称 === kind &&
    configuration.能否拾起 === false &&
    configuration.是否正常物品 === false &&
    configuration.阻碍怪物 === false &&
    typeof configuration.强化 === 'boolean' &&
    configuration.x === plant.x &&
    configuration.y === plant.y &&
    (configuration.层数 == null || configuration.层数 === plant.floor) &&
    object(data) &&
    counter(data.倒计时) &&
    data.倒计时 > 0 &&
    data.倒计时 <= (configuration.强化 ? 35 : 25) &&
    data.攻击力 === (configuration.强化 ? 14 : 7) &&
    data.爆炸时间 === -1 &&
    counter(data.攻击范围) &&
    counter(data.冷却) &&
    counter(data.冷却剩余) &&
    // The original hit may leave durability at zero before the next native expiry check.
    Number.isFinite(data.耐久) &&
    Number.isFinite(data.原耐久) &&
    data.原耐久 >= 0
  );
}

/** Prove the complete inert floor/item/body graph; never replay the paid wand cast.
 * A source needs its original timer and current-floor footprint, or its genuine sealed stash.
 * Pre-v5 checkpoints receive a fresh empty leaf, not an implicit compatibility claim.
 */
export function readHostChargedPlants(saved, { actors, items, owners, worldItems, recordKey } = {}) {
  check(object(saved), 'unsupported checkpoint version');
  const versionDescriptor = Object.getOwnPropertyDescriptor(saved, 'version'),
    executionDescriptor = Object.getOwnPropertyDescriptor(saved, 'execution');
  check(
    versionDescriptor &&
      Object.hasOwn(versionDescriptor, 'value') &&
      versionDescriptor.enumerable &&
      [1, 2, 3, 4, 5, 6, 7, 8].includes(versionDescriptor.value),
    'unsupported checkpoint version',
  );
  check(
    !executionDescriptor || (Object.hasOwn(executionDescriptor, 'value') && executionDescriptor.enumerable),
    'execution container is not inert data',
  );
  const execution = executionDescriptor?.value;
  if (![5, 6, 7, 8].includes(versionDescriptor.value)) {
    check(
      execution == null || !Object.hasOwn(execution, 'chargedPlants'),
      'old checkpoints cannot carry charged execution',
    );
    // Every historical Host refused these native execution roots. An absent leaf
    // cannot launder a naked timer, ground, stash, private or embedded magic source.
    scanItemRecords(saved, (record) =>
      check(record.类名 !== kind, 'old checkpoints cannot carry native charged sources'),
    );
    return { version: 1, plants: [] };
  }
  check(object(execution), 'execution container is not plain data');
  const chargedDescriptor = Object.getOwnPropertyDescriptor(execution, 'chargedPlants');
  check(
    chargedDescriptor && Object.hasOwn(chargedDescriptor, 'value') && chargedDescriptor.enumerable,
    'invalid shape',
  );
  const data = chargedDescriptor.value;
  check(validateHostChargedPlantsShape(data), 'invalid shape');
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
  // One complete native DATA walk discovers every class and counts actual aliases.
  // Do not scan the whole tree once per receipt or silently omit unclaimed classes.
  scanItemRecords(saved, (record) => {
    const id = record.唯一标识符串;
    if (record.类名 === kind) check(plants.has(id), 'native charged source has no execution receipt');
    if (plants.has(id)) counts.set(id, (counts.get(id) ?? 0) + 1);
  });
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
        if (record.类名 === kind)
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
  for (const actor of actors) {
    check(
      array(actor.items, MAX_TREE_NODES, object) &&
        array(actor.inventory, MAX_TREE_NODES, itemId) &&
        array(actor.pets, MAX_TREE_NODES, itemId) &&
        array(actor.equipment, MAX_TREE_NODES, object),
      'private body graph is incomplete',
    );
    for (const id of [...actor.inventory, ...actor.pets]) privateMemberships.add(id);
    for (const entry of actor.equipment) privateMemberships.add(entry.id);
  }
  check(array(saved.sources, MAX_TREE_NODES, object), 'retained source graph is incomplete');
  check(array(saved.monsters, MAX_TREE_NODES, object), 'monster state graph is incomplete');

  const survival = saved.interactions?.version === 8 ? saved.interactions.survival : null;
  if (survival !== null) {
    check(validateHostSurvivalShape(survival), 'survival backup graph is invalid');
    if (survival.arena)
      for (const backup of [...survival.arena.backups, ...(survival.arena.extraBackups ?? [])])
        if (backup.itemId !== null) add(backups, backup.itemId, { floor: survival.arena.floor, backup });
  }
  if (data.plants.some((plant) => plant.phase === 'stashed')) {
    check(survival !== null, 'stashed source has no native arena');
    // The complete ring/compound/legacy journal, not a phase label, authorizes a hidden source.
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
        plant.floor === game.当前层数 &&
        plantData(record, plant) &&
        worldRecord &&
        recordKey(record) === recordKey(worldRecord) &&
        !owners.has(plant.id) &&
        !privateMemberships.has(plant.id) &&
        floor &&
        plant.x < size &&
        plant.y < size,
      'source lacks its exact native item, current floor or physical caster',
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
        counts.get(plant.id) === 2 &&
          groundEntries.length === 1 &&
          locations.length === 1 &&
          groundEntries[0].floor === plant.floor &&
          recordKey(groundEntries[0].record) === recordKey(record) &&
          locations[0].floor === plant.floor &&
          locations[0].x === plant.x &&
          locations[0].y === plant.y &&
          hidden.length === 0,
        'active source lacks its original unique ground and timer roots',
      );
    }
  }
  return data;
}
