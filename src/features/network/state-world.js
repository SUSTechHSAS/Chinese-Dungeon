import {
  createFloorRecord,
  restoreFloorDoors,
  restoreFloorGrid,
} from '../../persistence/floor-grid-restoration.js';
import {
  restoreFloorGroundItems,
  restoreFloorTimers,
  restoreFloorItemLinks,
  restoreFloorSpawnerLinks,
} from '../../persistence/floor-item-restoration.js';
import {
  restoreFloorMonsters,
  restoreFloorMonsterLinks,
  restoreCentipedeLinks,
  restoreRoyalGuardLinks,
} from '../../persistence/floor-monster-restoration.js';
import {
  restoreFloorRewardData,
  restoreNetworkFloorChallengeData,
  rebindNetworkChallengeMonsters,
  restoreNetworkChallengeState,
} from '../../persistence/floor-room-restoration.js';
import {
  classifyStairPlaceholderIdentity,
  isNamedStairPlaceholderIdentity,
} from '../world/stair-placeholder-identity.js';
import { restoreTimedMonsterReferences } from '../persistence/timed-monsters.js';

const floorFields = [
  '房间列表',
  '门实例列表',
  '上锁房间列表',
  '已访问房间',
  '已揭示洞穴格子',
  '地牢生成方式',
  '房间地图',
  '所有怪物',
  '所有计时器',
  '当前天气效果',
];
const validPosition = (entity, size) =>
  (entity.x == null && entity.y == null) ||
  (Number.isSafeInteger(entity.x) &&
    Number.isSafeInteger(entity.y) &&
    entity.x >= 0 &&
    entity.y >= 0 &&
    entity.x < size &&
    entity.y < size);

const namedStairIds = { has: isNamedStairPlaceholderIdentity };

function registerNamedSource(codec, record, cell, x, y, floor, mode) {
  const identity = classifyStairPlaceholderIdentity(
    record?.唯一标识符串,
    cell?.类型,
    floor,
    mode,
    codec.ports.data.单元格类型.楼梯上楼,
    codec.ports.data.单元格类型.楼梯下楼,
  );
  if (!identity || identity === 'numeric' || typeof codec.registerNativeStairSource !== 'function')
    throw new TypeError('A named native stair requires its actual floor mode and direction');
  codec.registerNativeStairSource(record, cell, x, y, floor, mode);
}

function prepareFullNamedStairSources(codec, data, floor) {
  const sources = new Map(),
    cells = new Map();
  for (const record of data.序列化地上物品) {
    const id = record.唯一标识符串;
    if (!namedStairIds.has(id)) continue;
    if (sources.has(id)) throw new TypeError('Duplicate named native stair ground source');
    sources.set(id, record);
  }
  if ([...data.序列化物品列表, ...data.所有传送门].some((record) => namedStairIds.has(record.唯一标识符串)))
    throw new TypeError('A named native stair cannot be a timer or portal');
  for (let y = 0; y < data.序列化地牢格子.length; y++)
    for (let x = 0; x < data.序列化地牢格子[y].length; x++) {
      const cell = data.序列化地牢格子[y][x],
        id = cell?.关联物品标识;
      if (!namedStairIds.has(id)) continue;
      if (cells.has(id)) throw new TypeError('Duplicate named native stair cell source');
      cells.set(id, { cell, x, y });
    }
  for (const id of new Set([...sources.keys(), ...cells.keys()])) {
    const source = cells.get(id),
      record = sources.get(id);
    if (!source || !record) throw new TypeError('A named native stair needs one ground/cell pair');
    registerNamedSource(codec, record, source.cell, source.x, source.y, floor, data.地牢生成方式);
  }
  // Native per-cell restoration owns each shared Symbol.for placeholder.
  // Do not preload named stair records into the true-item/inventory map.
  data.序列化地上物品 = data.序列化地上物品.filter((record) => !sources.has(record.唯一标识符串));
}

function prepareDirtyNamedStairSources(codec, data, previousWorld) {
  const entries = data.脏单元格,
    sources = new Map();
  if (data.计时器物品.some((record) => namedStairIds.has(record.唯一标识符串)))
    throw new TypeError('A named native stair delta cannot be a timer');
  for (const entry of entries) {
    const cellId = entry.单元格?.关联物品标识,
      recordId = entry.物品?.唯一标识符串;
    if (!namedStairIds.has(cellId) && !namedStairIds.has(recordId)) continue;
    if (!namedStairIds.has(cellId) || cellId !== recordId || sources.has(cellId))
      throw new TypeError('Invalid or duplicate named native stair dirty pair');
    sources.set(cellId, entry);
  }
  if (!sources.size) return data;
  const dirty = new Set(entries.map(({ x, y }) => x + ',' + y));
  if (dirty.size !== entries.length) throw new TypeError('Duplicate named stair dirty coordinates');
  // Each direction has its own pin. A changed source may replace/clear its
  // old cell but cannot duplicate a same-ID untouched source.
  for (let y = 0; y < previousWorld.地牢.length; y++)
    for (let x = 0; x < previousWorld.地牢[y].length; x++)
      if (!dirty.has(x + ',' + y) && sources.has(String(previousWorld.地牢[y][x]?.关联物品?.唯一标识)))
        throw new TypeError('A named native stair delta duplicates an untouched source');
  const detached = new Map();
  for (const source of sources.values()) {
    registerNamedSource(
      codec,
      source.物品,
      source.单元格,
      source.x,
      source.y,
      previousWorld.当前层数,
      previousWorld.地牢生成方式,
    );
    const { 物品, ...cellSource } = source;
    detached.set(source, cellSource);
  }
  return { ...data, 脏单元格: entries.map((entry) => detached.get(entry) ?? entry) };
}

function restoreLegacyGiantParts(ports, monsters) {
  const Giant = ports.types.巨人怪物;
  const Part = ports.types.巨人部位;
  if (typeof Giant !== 'function' || typeof Part !== 'function') return;
  const savedParts = new Map();
  for (const monster of monsters) {
    if (!(monster instanceof Part)) continue;
    const key = `${monster.x},${monster.y}`;
    const entries = savedParts.get(key) ?? [];
    entries.push(monster);
    savedParts.set(key, entries);
  }
  for (const giant of monsters) {
    if (!(giant instanceof Giant) || giant.x == null || giant.y == null) continue;
    for (let index = 0; index < (giant.部位偏移?.length ?? 0); index++) {
      const { dx, dy } = giant.部位偏移[index];
      const entries = savedParts.get(`${giant.x + dx},${giant.y + dy}`) ?? [];
      if (entries.length > 1) throw new TypeError('Ambiguous network giant part reference');
      const part = entries[0];
      if (!part) continue;
      if (part.主体 != null && part.主体 !== giant)
        throw new TypeError('Network giant part belongs to another body');
      // Old room saves contain roster rows for these same three children. Keep
      // their indexes/statuses, but do not manufacture a second overlapping body.
      giant.部位列表[index] = part;
      part.主体 = giant;
    }
  }
}

function prepareMonsterAttachments(ports, monsters, indexes) {
  const attached = new Set();
  for (let index = 0; index < monsters.length; index++) {
    const monster = monsters[index];
    if (!(monster.当前生命值 > 0) || monster.x == null || monster.y == null) continue;
    if (ports.shouldAttachMonster?.(monster, index) === false) continue;
    const cell = ports.world.地牢[monster.y]?.[monster.x];
    if (!cell) continue;
    if (typeof cell.关联怪物 === 'number') {
      // A retained source/corpse can share coordinates with the actual occupant.
      // The serialized cell index, not roster ordering, identifies that occupant.
      if (indexes.get(cell.关联怪物) !== monster) continue;
    } else if (cell.类型 === ports.data.单元格类型.墙壁) continue;
    attached.add(monster);
  }
  return attached;
}

function clearRetiredMonsterReferences(ports, monsters, indexes, attached, edit) {
  const retired = new Set(
    monsters
      .filter((monster) => !attached.has(monster))
      .flatMap((monster) => [monster, ...(monster.部位列表 ?? [])]),
  );
  for (const monster of retired) {
    const cell = ports.world.地牢[monster.y]?.[monster.x];
    if (typeof cell?.关联怪物 !== 'number' || indexes.get(cell.关联怪物) !== monster) continue;
    const next = edit(monster.x, monster.y);
    next.关联怪物 = null;
    if (next.类型 === ports.data.单元格类型.怪物 && !next.关联物品) next.类型 = monster.当前格 ?? null;
  }
}

function monsterAttachmentPorts(ports, attached) {
  return Object.create(ports, { shouldAttachMonster: { value: (monster) => attached.has(monster) } });
}

function checkMonsters(monsters, size, attached) {
  const occupied = new Map();
  for (const monster of monsters) {
    if (!validPosition(monster, size)) throw new TypeError('Network monster is outside the floor');
    const parts = [monster, ...(monster.部位列表 || [])];
    for (let i = 0; i < parts.length; i++) {
      const entity = parts[i];
      const offset = monster.部位偏移?.[i - 1];
      const x = offset ? monster.x + offset.dx : entity.x;
      const y = offset ? monster.y + offset.dy : entity.y;
      if (x == null && y == null) continue;
      if (!validPosition({ x, y }, size))
        throw new TypeError('Network monster footprint is outside the floor');
      if (!attached.has(monster)) continue;
      const key = `${x},${y}`;
      if (occupied.has(key) && occupied.get(key) !== entity)
        throw new TypeError('Network monster footprints overlap');
      occupied.set(key, entity);
    }
  }
}

/** Only detached containers are written. Constructors see this floor before any monster is made. */
export function prepareNetworkFloor(codec, message) {
  const { ports, instances, symbols } = codec;
  const data = structuredClone(message.地图数据);
  const world = ports.world;
  const floor = createFloorRecord(ports, data);
  world.当前层数 = message.层数;
  // Native trap/terrain constructors may register timers even during detached
  // decoding. Point every floor-local root at this floor before constructing an
  // item, so those provisional writes cannot mutate a previously retained floor.
  // The saved grid, monster and timer records still define the final membership.
  world.地牢 = floor.地牢数组;
  for (const key of floorFields) world[key] = floor[key];
  // Door constructors auto-register a provisional ID before restoreFloorDoors
  // assigns the saved ID. Keep that scratch registry separate from the floor's
  // authoritative saved-ID map, which is installed after grid reconstruction.
  world.门实例列表 = new Map();
  prepareFullNamedStairSources(codec, data, message.层数);
  for (const record of [...data.序列化地上物品, ...data.序列化物品列表]) codec.decodeItem(record);
  const ground = restoreFloorGroundItems(ports, data, instances, symbols);
  const doors = restoreFloorDoors(ports, floor, data, symbols);
  restoreFloorGrid(ports, floor, data, instances, doors);
  world.地牢 = floor.地牢数组;
  world.门实例列表 = floor.门实例列表;
  restoreFloorRewardData(floor, data);
  const indexes = restoreFloorMonsters(ports, floor, data, instances);
  restoreLegacyGiantParts(ports, floor.所有怪物);
  const attached = prepareMonsterAttachments(ports, floor.所有怪物, indexes);
  checkMonsters(floor.所有怪物, world.地牢大小, attached);
  clearRetiredMonsterReferences(ports, floor.所有怪物, indexes, attached, (x, y) => world.地牢[y][x]);
  restoreFloorMonsterLinks(monsterAttachmentPorts(ports, attached), floor, indexes);
  restoreCentipedeLinks(ports, floor);
  restoreRoyalGuardLinks(ports, floor);
  restoreFloorTimers(ports, floor, data, instances, symbols);
  restoreFloorItemLinks(ports, floor, instances, symbols);
  restoreNetworkFloorChallengeData(floor, data, symbols, indexes, ports.types, attached);
  restoreFloorSpawnerLinks(ports, floor, ground, instances);
  for (const key of floorFields) world[key] = floor[key];
  world.红蓝开关状态 = message.开关.redBlue;
  world.绿紫开关状态 = message.开关.greenPurple;
  world.所有传送门 = data.所有传送门.map((record) => {
    const item = instances.get(record.唯一标识符串);
    if (!item) throw new TypeError('Network portal reference is unresolved');
    return item;
  });
  return world;
}

const linkedMonsterClasses = [
  '巨人怪物',
  '巨人部位',
  '蜈蚣怪物',
  '蜈蚣部位',
  '王座守护者',
  '墓碑',
  '召唤师怪物',
  '幽灵仆从',
  '旋风怪物',
  '大魔法师',
];

function retainedNetworkMonsters(codec, data, previousRecords, previousWorld) {
  const retained = new Set();
  if (!previousRecords) return retained;
  const { ports } = codec;
  const linkedTypes = linkedMonsterClasses
    .map((key) => ports.types[key])
    .filter((Type) => typeof Type === 'function');
  const touchedItems = new Set();
  for (const entry of data.脏单元格) {
    if (entry.物品) touchedItems.add(entry.物品.唯一标识符串);
    if (entry.单元格.关联物品标识) touchedItems.add(entry.单元格.关联物品标识);
  }
  for (const item of data.计时器物品) touchedItems.add(item.唯一标识符串);
  data.活跃怪物.forEach((record, index) => {
    if (record !== previousRecords[index]) return;
    const monster = previousWorld.所有怪物[index];
    const target = record.配置.仇恨目标标识;
    if (
      !monster ||
      ports.constructors[record.类名] !== monster.constructor ||
      monster.x !== record.配置.x ||
      monster.y !== record.配置.y ||
      monster.部位列表?.length ||
      record.配置.偷到的武器列表序列化?.length ||
      (typeof target === 'string' && target.startsWith('怪物_')) ||
      Object.hasOwn(record.配置, '混沌裂隙') ||
      linkedTypes.some((Type) => monster instanceof Type)
    )
      return;
    const drop = record.掉落物;
    if (drop && (touchedItems.has(drop.唯一标识符串) || !codec.retainMonsterDrop(drop, monster.掉落物)))
      return;
    retained.add(monster);
  });
  return retained;
}

/** Row/cell copy-on-write: untouched cells retain their identity and are never mutated by preparation. */
export function prepareNetworkWorldUpdate(
  codec,
  data,
  previousWorld,
  { retainEntities = false, previousMonsterRecords = null } = {},
) {
  const { ports, instances, symbols } = codec;
  const world = ports.world;
  data = prepareDirtyNamedStairSources(codec, data, previousWorld);
  const original = previousWorld.地牢;
  world.地牢 = original.slice();
  const edited = new Set();
  const dirty = new Set(data.脏单元格.map(({ x, y }) => `${x},${y}`));
  const attachedTimers = new Set();
  const unchangedOverlays = new Map();
  const edit = (x, y) => {
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || !original[y]?.[x])
      throw new TypeError('Network dirty cell is outside the floor');
    if (world.地牢[y] === original[y]) world.地牢[y] = original[y].slice();
    const key = `${x},${y}`;
    if (!edited.has(key)) {
      const cell = original[y][x];
      world.地牢[y][x] = Object.assign(Object.create(Object.getPrototypeOf(cell)), cell);
      edited.add(key);
    }
    return world.地牢[y][x];
  };
  const restoreDirtyCells = () => {
    if (!data.脏单元格.length) return;
    const doors = new Map([...world.门实例列表].map(([key, door]) => [String(key), door]));
    const noMonsters = new Map();
    for (const entry of data.脏单元格) {
      edit(entry.x, entry.y);
      const cell = codec.decodeCell(entry.单元格, entry.x, entry.y, instances, noMonsters, doors);
      if (entry.物品) cell.关联物品 = instances.get(entry.物品.唯一标识符串);
      world.地牢[entry.y][entry.x] = cell;
    }
  };
  const applySwitches = () => {
    if (data.开关) {
      world.红蓝开关状态 = data.开关.redBlue;
      world.绿紫开关状态 = data.开关.greenPurple;
    }
  };

  // The host confirmed all monster and timer records are identical. An unrelated tile
  // change or effect needs no new native objects, relinking or health-bar teardown.
  const touchesBody = (body) => dirty.has(String(body.x) + ',' + body.y);
  if (
    retainEntities &&
    !data.计时怪物引用?.length &&
    !data.活跃怪物.some((record) => Object.hasOwn(record.配置, '混沌裂隙')) &&
    !data.怪物移动事件?.length &&
    !Object.hasOwn(data, '挑战状态列表') &&
    !data.脏单元格.some((entry) => entry.物品 || entry.单元格.关联物品标识 != null) &&
    !previousWorld.所有计时器.some(touchesBody) &&
    !previousWorld.所有怪物.some(
      (monster) => touchesBody(monster) || monster.部位列表?.some(touchesBody),
    )
  ) {
    if (!data.脏单元格.length) world.地牢 = original;
    restoreDirtyCells();
    world.所有计时器 = previousWorld.所有计时器;
    world.怪物状态表 = previousWorld.怪物状态表;
    applySwitches();
    return world;
  }
  const retainedMonsters = retainedNetworkMonsters(codec, data, previousMonsterRecords, previousWorld);
  for (const monster of previousWorld.所有怪物) {
    // A dirty entry will replace the cell below. Other cells can keep the existing body.
    if (retainedMonsters.has(monster)) continue;
    for (const entity of [monster, ...(monster.部位列表 || [])]) {
      const previousCell = original[entity.y]?.[entity.x];
      if (previousCell?.关联怪物 !== entity) continue;
      const key = `${entity.x},${entity.y}`;
      if (!dirty.has(key) && previousCell.关联物品)
        unchangedOverlays.set(key, {
          x: entity.x,
          y: entity.y,
          type: previousCell.类型,
          itemId: String(previousCell.关联物品.唯一标识),
        });
      const cell = edit(entity.x, entity.y);
      cell.关联怪物 = null;
      if (cell.类型 === ports.data.单元格类型.怪物) cell.类型 = entity.当前格 ?? null;
    }
  }
  for (const old of previousWorld.所有计时器) {
    if (original[old.y]?.[old.x]?.关联物品 !== old) continue;
    attachedTimers.add(String(old.唯一标识));
    const cell = edit(old.x, old.y);
    cell.关联物品 = null;
    if (cell.类型 === ports.data.单元格类型.物品) cell.类型 = null;
  }
  // Populate identities before resolving cell references; a record can be referenced by both lists.
  for (const entry of data.脏单元格) if (entry.物品) codec.decodeItem(entry.物品);
  const timers = data.计时器物品.map((record) => codec.decodeItem(record));
  restoreDirtyCells();
  const indexes = new Map();
  const monsters = data.活跃怪物.map((record, index) => {
    const monster = previousWorld.所有怪物[index];
    if (!retainedMonsters.has(monster)) return codec.decodeMonster(record, instances, indexes);
    indexes.set(index, monster);
    const status = previousWorld.怪物状态表?.get(monster);
    if (status) world.怪物状态表.set(monster, status);
    return monster;
  });
  restoreLegacyGiantParts(ports, monsters);
  const attached = prepareMonsterAttachments(ports, monsters, indexes);
  checkMonsters(monsters, world.地牢大小, attached);
  clearRetiredMonsterReferences(ports, monsters, indexes, attached, edit);
  for (const monster of monsters) {
    if (monster.x == null) continue;
    if (
      retainedMonsters.has(monster) &&
      !touchesBody(monster) &&
      original[monster.y]?.[monster.x]?.关联怪物 === monster
    )
      continue;
    edit(monster.x, monster.y);
    for (const offset of monster.部位偏移 || []) edit(monster.x + offset.dx, monster.y + offset.dy);
  }
  const floor = { ...world, 地牢数组: world.地牢, 所有怪物: monsters, 所有计时器: timers };
  restoreFloorMonsterLinks(monsterAttachmentPorts(ports, attached), floor, indexes);
  restoreCentipedeLinks(ports, floor);
  restoreRoyalGuardLinks(ports, floor);
  for (const timer of timers) {
    if (!validPosition(timer, world.地牢大小)) throw new TypeError('Network timer is outside the floor');
    if (
      timer.x != null &&
      attachedTimers.has(String(timer.唯一标识)) &&
      !dirty.has(`${timer.x},${timer.y}`)
    ) {
      const cell = edit(timer.x, timer.y);
      if (cell.关联物品 && cell.关联物品 !== timer)
        throw new TypeError('Network timer destination is occupied by another item');
      cell.关联物品 = timer;
      if (cell.类型 == null) cell.类型 = ports.data.单元格类型.物品;
    }
  }
  restoreTimedMonsterReferences(ports, floor, {
    序列化怪物列表: data.活跃怪物,
    计时怪物引用: data.计时怪物引用,
  });
  // Clearing old roots and reattaching new native bodies/timers is not a
  // terrain update. A non-dirty, still-identical item/body overlay keeps its
  // original authoritative type, including giant slots with 当前格 === null.
  for (const overlay of unchangedOverlays.values()) {
    const cell = world.地牢[overlay.y][overlay.x];
    if (cell.关联怪物 && cell.关联物品 && String(cell.关联物品.唯一标识) === overlay.itemId)
      cell.类型 = overlay.type;
  }
  world.所有怪物 = monsters;
  if (Object.hasOwn(data, '挑战状态列表'))
    restoreNetworkChallengeState(world, previousWorld, data, symbols, indexes, ports.types, attached);
  else rebindNetworkChallengeMonsters(world, previousWorld, indexes, data.活跃怪物, ports.types, attached);
  floor.房间列表 = world.房间列表;
  floor.上锁房间列表 = world.上锁房间列表;
  world.所有计时器 = timers;
  world.所有传送门 = (previousWorld.所有传送门 || []).map(
    (item) => instances.get(String(item.唯一标识)) ?? item,
  );
  restoreFloorItemLinks(
    ports,
    floor,
    new Map([...instances].filter(([, item]) => codec.decoded.has(item))),
    symbols,
  );
  applySwitches();
  return world;
}

const networkWorldIndexes = new WeakMap();

function collectQueuedWorldItems(queue) {
  const items = new Map();
  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    if (!item?.唯一标识) continue;
    const id = String(item.唯一标识);
    if (items.has(id)) {
      if (items.get(id) !== item) throw new TypeError(`World item identity has multiple instances: ${id}`);
      continue;
    }
    items.set(id, item);
    queue.push(...(item.自定义数据?.get('库存') || []), ...Object.values(item.自定义数据?.get('装备') || {}));
  }
  return items;
}

/** Walk the active world roots, not every historical record ever decoded. */
export function collectNetworkWorldItems(world) {
  const queue = [...world.所有计时器, ...(world.所有传送门 || [])];
  for (const row of world.地牢)
    for (const cell of row)
      if (cell.关联物品?.唯一标识 && cell.关联物品.类型 !== '楼梯') queue.push(cell.关联物品);
  for (const monster of world.所有怪物) queue.push(monster.掉落物, ...(monster.偷到的武器列表 || []));
  return collectQueuedWorldItems(queue);
}

/** One detached preparation pass. Never cache this index across live-world revisions. */
export function createNetworkWorldIndex(world) {
  const queue = [...world.所有计时器, ...(world.所有传送门 || [])],
    locations = new Map();
  let unresolvedMonster = false;
  for (let y = 0; y < world.地牢.length; y++) {
    const row = world.地牢[y];
    for (let x = 0; x < row.length; x++) {
      const cell = row[x],
        item = cell.关联物品;
      if (typeof cell.关联怪物 === 'number') unresolvedMonster = true;
      if (!item) continue;
      // Match the private alias boundary's own-data identity, not an executable getter.
      const id = String(Object.getOwnPropertyDescriptor(item, '唯一标识')?.value),
        previous = locations.get(id);
      if (previous) previous.count++;
      else locations.set(id, { item, cell, x, y, count: 1 });
      if (item.唯一标识 && item.类型 !== '楼梯') queue.push(item);
    }
  }
  for (const monster of world.所有怪物) queue.push(monster.掉落物, ...(monster.偷到的武器列表 || []));
  const index = Object.freeze({ items: collectQueuedWorldItems(queue) });
  networkWorldIndexes.set(index, {
    world,
    dungeon: world.地牢,
    monsters: world.所有怪物,
    timers: world.所有计时器,
    portals: world.所有传送门,
    floor: world.当前层数,
    size: world.地牢大小,
    locations,
    unresolvedMonster,
  });
  return index;
}

function currentNetworkWorldIndex(index, world) {
  const record = networkWorldIndexes.get(index);
  return record &&
    record.world === world &&
    record.dungeon === world.地牢 &&
    record.monsters === world.所有怪物 &&
    record.timers === world.所有计时器 &&
    record.portals === world.所有传送门 &&
    record.floor === world.当前层数 &&
    record.size === world.地牢大小
    ? record
    : null;
}

/** A forged, retired or different-candidate token cannot bypass the original full scan. */
export function getNetworkWorldGroundLocations(index, world, items) {
  const record = currentNetworkWorldIndex(index, world);
  if (!record) return null;
  const locations = new Map();
  for (const [id, location] of record.locations) if (items.has(id)) locations.set(id, { ...location });
  return locations;
}

/** Candidate writes retire the proof before changing a ground alias. */
export function invalidateNetworkWorldIndex(index) {
  return networkWorldIndexes.delete(index);
}

/** Preserve the original validation boundary after private/world alias checks. */
export function assertNetworkWorldMonsterLinks(index, world) {
  const record = currentNetworkWorldIndex(index, world);
  if (record) {
    if (record.unresolvedMonster) throw new TypeError('Unresolved network cell monster reference');
    return;
  }
  for (const row of world.地牢)
    for (const cell of row)
      if (typeof cell.关联怪物 === 'number') throw new TypeError('Unresolved network cell monster reference');
}
