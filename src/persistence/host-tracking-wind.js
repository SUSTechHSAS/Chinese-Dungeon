// This is inert checkpoint data, never a caster, inventory item, summon or execution lease.
// Native source binding and the exact remaining lifetime belong to the disposable candidate.

const MAX_GRID_SIZE = 512;
const MAX_RECORDS = MAX_GRID_SIZE * MAX_GRID_SIZE;
const MAX_TREE_NODES = 4000000;
const MAX_TREE_DEPTH = 64;
const kind = '追踪风弹弹头';
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const actorId = (value) =>
  typeof value === 'string' && value.length > 0 && value.length <= 256 && value.trim().length > 0;
const itemId = (value) => typeof value === 'string' && value.startsWith('Symbol(') && value.endsWith(')');
const object = (value) => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};
const own = (value, key) => {
  const field = value && Object.getOwnPropertyDescriptor(value, key);
  return field && Object.hasOwn(field, 'value') ? field.value : undefined;
};
const keyFor = (floor, index) => `${floor}:${index}`;

function shape(value, keys) {
  if (!object(value)) return false;
  const descriptors = Object.getOwnPropertyDescriptors(value);
  return (
    Reflect.ownKeys(descriptors).length === keys.length &&
    keys.every((key) => {
      const field = descriptors[key];
      return field && Object.hasOwn(field, 'value') && field.enumerable;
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
    const field = descriptors[index];
    if (!field || !Object.hasOwn(field, 'value') || !field.enumerable || !test(field.value)) return false;
  }
  return true;
}

function missileShape(value) {
  return (
    shape(value, ['ownerId', 'floor', 'index', 'remaining', 'phase']) &&
    actorId(value.ownerId) &&
    Number.isSafeInteger(value.floor) &&
    counter(value.index) &&
    counter(value.remaining) &&
    value.remaining > 0 &&
    value.remaining <= 25 &&
    value.phase === 'active'
  );
}

/** Closed v1 active-only receipts. A stashed label cannot mint a floor lifetime. */
export function validateHostTrackingWindShape(data) {
  try {
    return (
      shape(data, ['version', 'missiles']) &&
      data.version === 1 &&
      array(data.missiles, MAX_RECORDS, missileShape) &&
      new Set(data.missiles.map((entry) => keyFor(entry.floor, entry.index))).size === data.missiles.length
    );
  } catch {
    return false;
  }
}

const check = (condition, message) => {
  if (!condition)
    throw Object.assign(new TypeError('Host checkpoint: tracking wind ' + message), {
      code: 'CHECKPOINT_TRACKING_WIND_DATA',
    });
};

/** One full DATA walk, not a per-missile search. Includes private, drop, source and stash trees. */
function scanNativeRecords(root, visit) {
  const pending = [[root, 0]];
  let nodes = 0,
    scheduled = 1;
  while (pending.length) {
    const [value, depth] = pending.pop();
    check(++nodes <= MAX_TREE_NODES && depth <= MAX_TREE_DEPTH, 'data exceeds inert tree limits');
    if (value === null || typeof value === 'string' || typeof value === 'boolean') continue;
    if (typeof value === 'number') {
      check(Number.isFinite(value), 'non-finite data');
      continue;
    }
    const isArray = Array.isArray(value);
    check(isArray ? Object.getPrototypeOf(value) === Array.prototype : object(value), 'non-plain data');
    const descriptors = Object.getOwnPropertyDescriptors(value),
      keys = Reflect.ownKeys(descriptors);
    if (isArray) {
      const length = descriptors.length?.value;
      check(
        counter(length) && length <= MAX_TREE_NODES && keys.length === length + 1,
        'sparse or extended array',
      );
      for (let index = 0; index < length; index++) check(Object.hasOwn(descriptors, index), 'sparse array');
    }
    for (const key of keys) {
      const field = descriptors[key];
      check(
        typeof key === 'string' &&
          Object.hasOwn(field, 'value') &&
          !['__proto__', 'prototype', 'constructor'].includes(key),
        'unsafe data property',
      );
      if (isArray && key === 'length') continue;
      check(field.enumerable, 'hidden data property');
      // Bound the queued work as well as completed visits; a broad object must not
      // allocate an unbounded frontier before its first invalid child is visited.
      check(++scheduled <= MAX_TREE_NODES && depth + 1 <= MAX_TREE_DEPTH, 'data exceeds inert tree limits');
      pending.push([field.value, depth + 1]);
    }
    // Detect the declared native class even when a malformed/private item record omits UID/config.
    // A repeated JS object is counted once per actual tree occurrence, just as separate JSON copies.
    if (!isArray && own(value, '类名') === kind) visit(value);
  }
}

function savedActorRecords(saved, supplied) {
  check(
    actorId(saved.localId) &&
      object(saved.engine) &&
      ['player', 'observer'].includes(saved.engine.role) &&
      object(saved.engine.actor) &&
      saved.engine.actor.id === saved.localId &&
      array(saved.actors, 64, object),
    'missing saved actor roster',
  );
  const records = [saved.engine.actor, ...saved.actors],
    original = new Set(records);
  check(
    records.length <= 65 &&
      records.every((actor) => actorId(actor.id)) &&
      new Set(records.map((actor) => actor.id)).size === records.length,
    'duplicate saved actor roster',
  );
  // The root normally passes checkpointActorRecords(saved). A second hand-made actor table is
  // not an alternate authority for a receipt; callers may also omit it and use this original table.
  if (supplied !== undefined)
    check(
      array(supplied, 65, object) &&
        supplied.length === records.length &&
        new Set(supplied).size === supplied.length &&
        supplied.every((actor) => original.has(actor)),
      'actor context is not the original saved roster',
    );
  for (const actor of records)
    check(
      typeof actor.downed === 'boolean' &&
        object(actor.state) &&
        object(actor.state.attributes) &&
        object(actor.state.position) &&
        Number.isFinite(actor.state.attributes.当前生命值) &&
        array(actor.items, MAX_TREE_NODES, object) &&
        array(actor.inventory, MAX_TREE_NODES, itemId) &&
        array(actor.pets, MAX_TREE_NODES, itemId) &&
        array(actor.equipment, MAX_TREE_NODES, (entry) => object(entry) && itemId(entry.id)),
      'private body graph is incomplete',
    );
  return records;
}

function liveMonster(record, entry, size) {
  return (
    shape(record, ['类名', '怪物索引', '配置', '掉落物', '状态效果']) &&
    record.类名 === kind &&
    record.怪物索引 === entry.index &&
    object(record.配置) &&
    counter(record.配置.x) &&
    counter(record.配置.y) &&
    record.配置.x < size &&
    record.配置.y < size &&
    Number.isFinite(record.配置.当前生命值) &&
    record.配置.当前生命值 > 0 &&
    typeof record.配置.强化 === 'boolean' &&
    (!Object.hasOwn(record.配置, '生命周期') || record.配置.生命周期 === entry.remaining) &&
    (record.配置.层数 == null || record.配置.层数 === entry.floor) &&
    (record.掉落物 === null || object(record.掉落物)) &&
    (record.状态效果 === null || object(record.状态效果))
  );
}

/** Root v6 only. The existing root reader still validates generic monster state/reference/status
 * contracts, items, actor fields and the complete survival journal. This leaf adds native wind
 * completeness, not a second root schema or a source-null status-origin inference.
 */
export function readHostTrackingWind(saved, { actors } = {}) {
  check(object(saved), 'unsupported checkpoint version');
  const versionField = Object.getOwnPropertyDescriptor(saved, 'version'),
    executionField = Object.getOwnPropertyDescriptor(saved, 'execution');
  check(
    versionField &&
      Object.hasOwn(versionField, 'value') &&
      versionField.enumerable &&
      [1, 2, 3, 4, 5, 6, 7, 8].includes(versionField.value),
    'unsupported checkpoint version',
  );
  check(
    !executionField || (Object.hasOwn(executionField, 'value') && executionField.enumerable),
    'execution container is not inert data',
  );
  const execution = executionField?.value;
  if (versionField.value < 6) {
    check(execution == null || !Object.hasOwn(execution, 'trackingWind'), 'old checkpoint carries wind leaf');
    // Historical Host never admitted a live/stashed/cached head. An absent leaf cannot launder
    // a bare native record anywhere into the local/observer legacy projectile adapter.
    scanNativeRecords(saved, () => check(false, 'old checkpoint carries bare wind'));
    return { version: 1, missiles: [] };
  }
  check(object(execution), 'execution container is not plain data');
  const windField = Object.getOwnPropertyDescriptor(execution, 'trackingWind');
  check(windField && Object.hasOwn(windField, 'value') && windField.enumerable, 'missing wind leaf');
  const data = windField.value;
  check(validateHostTrackingWindShape(data), 'invalid active receipt shape');
  const occurrences = new Map();
  scanNativeRecords(saved, (record) => occurrences.set(record, (occurrences.get(record) ?? 0) + 1));

  check(
    object(saved.game) && object(saved.game.所有地牢层数据) && Number.isSafeInteger(saved.game.当前层数),
    'missing world graph',
  );
  const game = saved.game,
    floors = game.所有地牢层数据,
    floorEntries = Object.entries(floors);
  check(
    floorEntries.length > 0 && floorEntries.length <= 256 && object(floors[game.当前层数]),
    'current floor is missing',
  );
  const actorRecords = savedActorRecords(saved, actors),
    bodyIds = new Set(
      actorRecords
        .filter((actor) => saved.engine.role !== 'observer' || actor.id !== saved.localId)
        .map((actor) => actor.id),
    ),
    receipts = new Map(data.missiles.map((entry) => [keyFor(entry.floor, entry.index), entry])),
    nativeRecords = new Map(),
    canonicalRecords = new Set(),
    locations = new Map();
  check(
    array(saved.sources, MAX_TREE_NODES, object) &&
      array(saved.summons, MAX_TREE_NODES, object) &&
      array(saved.monsters, MAX_TREE_NODES, object),
    'missing source or monster ledger',
  );
  for (const entry of data.missiles)
    check(
      bodyIds.has(entry.ownerId) && entry.floor === game.当前层数,
      'receipt has no physical current-floor caster',
    );

  for (const [number, floor] of floorEntries) {
    const floorNumber = Number(number),
      grid = floor?.序列化地牢格子,
      size = grid?.length,
      roster = floor?.序列化怪物列表;
    check(
      String(floorNumber) === number &&
        Number.isSafeInteger(floorNumber) &&
        object(floor) &&
        counter(size) &&
        size > 0 &&
        size <= MAX_GRID_SIZE &&
        array(grid, MAX_GRID_SIZE, (row) => array(row, MAX_GRID_SIZE, object) && row.length === size) &&
        array(
          roster,
          MAX_TREE_NODES,
          (record) => object(record) && typeof record.类名 === 'string' && object(record.配置),
        ) &&
        array(floor.序列化地上物品, MAX_TREE_NODES, object) &&
        array(floor.序列化物品列表, MAX_TREE_NODES, object),
      'incomplete floor graph',
    );
    for (const [index, record] of roster.entries()) {
      check(record.怪物索引 === index, 'monster roster was compacted or reordered');
      if (record.类名 !== kind) continue;
      const key = keyFor(floorNumber, index),
        receipt = receipts.get(key);
      check(
        receipt &&
          floorNumber === game.当前层数 &&
          liveMonster(record, receipt, size) &&
          occurrences.get(record) === 1 &&
          !canonicalRecords.has(record),
        'bare or duplicated native head',
      );
      nativeRecords.set(key, record);
      canonicalRecords.add(record);
    }
    // Numeric indexes are floor-scoped. The same index on a cached floor is not this head.
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const cell = grid[y][x],
          index = cell.关联怪物索引;
        if (index == null) continue;
        check(counter(index) && index < roster.length, 'unresolved grid monster index');
        const key = keyFor(floorNumber, index);
        if (roster[index].类名 !== kind) continue;
        check(
          receipts.has(key) && !locations.has(key) && counter(cell.类型) && cell.类型 > 0 && cell.类型 <= 8,
          'head has a repeated or sealed grid root',
        );
        // A real item can overlay a real monster (conveyor/reward/ignoreMonsters placement).
        // The parent floor/item reader proves that item UID; do not delete the overlay or
        // require the cell to have no item merely to make this source look simpler.
        locations.set(key, { x, y });
      }
    if (floor.序列化玩家仆从索引 !== undefined) {
      check(array(floor.序列化玩家仆从索引, MAX_TREE_NODES, counter), 'invalid legacy summon table');
      for (const index of floor.序列化玩家仆从索引)
        check(!receipts.has(keyFor(floorNumber, index)), 'head aliases a legacy player summon');
    }
    for (const record of roster) {
      const configuration = record.配置;
      if (configuration.当前召唤物索引列表 !== undefined) {
        check(
          array(configuration.当前召唤物索引列表, MAX_TREE_NODES, counter),
          'invalid native summon links',
        );
        for (const index of configuration.当前召唤物索引列表)
          check(!receipts.has(keyFor(floorNumber, index)), 'head aliases a native summon');
      }
      if (configuration.召唤者索引 != null)
        check(
          counter(configuration.召唤者索引) && !receipts.has(keyFor(floorNumber, configuration.召唤者索引)),
          'head aliases a native summoner',
        );
    }
  }
  check(
    nativeRecords.size === receipts.size && locations.size === receipts.size,
    'receipt has no complete current grid and roster',
  );
  for (const [record, count] of occurrences)
    check(
      count === 1 && canonicalRecords.has(record),
      'head has a timer private drop or retained source alias',
    );
  for (const [key, record] of nativeRecords) {
    const location = locations.get(key);
    check(
      location.x === record.配置.x && location.y === record.配置.y,
      'head grid coordinate differs from its native configuration',
    );
  }

  // The existing monster ledger owns actions/targets/hatred/status, not this new leaf.
  // In particular, status.ownerId may be another real effect caster (or a world snare).
  // It must NOT be inferred from this head's ownerId or from status.source === null.
  const headStates = new Set();
  for (const state of saved.monsters) {
    check(Number.isSafeInteger(state.floor) && counter(state.index), 'invalid monster state reference');
    const key = keyFor(state.floor, state.index);
    if (!receipts.has(key)) continue;
    check(
      shape(state, ['floor', 'index', 'ownerId', 'status', 'target', 'hatred', 'actions']) &&
        !headStates.has(key) &&
        counter(state.actions) &&
        state.actions <= 32 &&
        (state.target === null || object(state.target)) &&
        (state.hatred === null || object(state.hatred)) &&
        (state.status === null
          ? state.ownerId === null
          : object(state.status) &&
            (bodyIds.has(state.ownerId) || (state.status.worldSnare && state.ownerId === null))),
      'head has no unique supported action state',
    );
    headStates.add(key);
  }
  check(headStates.size === receipts.size, 'head action ledger is incomplete');
  for (const summon of saved.summons)
    check(
      Number.isSafeInteger(summon.floor) &&
        counter(summon.index) &&
        !receipts.has(keyFor(summon.floor, summon.index)),
      'head aliases a Host summon',
    );

  // Active-only: neither a canonical backup, its legacy mirror nor a fake compound receipt
  // may refer to this head. Full survival validation remains in the original root path.
  const survival = saved.interactions?.survival;
  let arena = null;
  if (survival !== undefined) {
    check(
      object(survival) && (survival.arena === null || object(survival.arena)),
      'invalid survival container',
    );
    arena = survival.arena;
    if (arena) {
      check(
        Number.isSafeInteger(arena.floor) &&
          array(arena.backups, MAX_RECORDS, object) &&
          (arena.extraBackups === undefined || array(arena.extraBackups, MAX_RECORDS, object)),
        'invalid canonical backup table',
      );
      for (const backup of [...arena.backups, ...(arena.extraBackups ?? [])]) {
        if (backup.monsterIndex != null)
          check(
            counter(backup.monsterIndex) && !receipts.has(keyFor(arena.floor, backup.monsterIndex)),
            'stashed head is unsupported',
          );
        if (backup.giantPart != null)
          check(
            object(backup.giantPart) &&
              counter(backup.giantPart.headIndex) &&
              !receipts.has(keyFor(arena.floor, backup.giantPart.headIndex)),
            'head aliases a compound backup',
          );
      }
    }
  }
  check(array(game.序列化生存挑战备份单元格, MAX_RECORDS, object), 'missing legacy backup table');
  for (const backup of game.序列化生存挑战备份单元格) {
    if (backup.关联怪物索引 != null)
      check(
        counter(backup.关联怪物索引) &&
          !receipts.has(keyFor(arena?.floor ?? game.当前层数, backup.关联怪物索引)),
        'head aliases a legacy stash mirror',
      );
    if (backup.giantPart != null)
      check(
        object(backup.giantPart) &&
          counter(backup.giantPart.headIndex) &&
          !receipts.has(keyFor(arena?.floor ?? game.当前层数, backup.giantPart.headIndex)),
        'head aliases a legacy compound mirror',
      );
  }
  // Original 4/6-turn source:null target stun is deliberately not a missile sub-lifetime.
  // The existing independent caster/floor status domain retains its own remaining turns.
  return data;
}
