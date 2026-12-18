import { collectPlayerItem } from '../features/inventory/actor-items.js';
import { dropPlayerItem } from '../features/inventory/actor-dropping.js';
import { getItemOwner } from '../features/items/ownership.js';
import { isWorldActor } from './actor-rules.js';
import { getWorldExplorationRecord, retireWorldExploration } from './world-actor-exploration-lifetime.js';

const busy = new WeakSet();
export const isExplorationInventoryBusy = (item) => busy.has(item);

function capture(runtime, actor, item) {
  const world = runtime.state.world,
    dungeon = world.地牢,
    floor = world.当前层数;
  const inventory = actor.inventory,
    equipment = actor.equipment,
    attributes = actor.attributes,
    position = actor.position;
  const id = item.唯一标识,
    data = item.自定义数据,
    owner = getItemOwner(item);
  const current = () =>
    isWorldActor(runtime, actor) &&
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.当前层数 === floor &&
    actor.inventory === inventory &&
    actor.equipment === equipment &&
    actor.attributes === attributes &&
    actor.position === position &&
    item.唯一标识 === id &&
    item.自定义数据 === data &&
    (getItemOwner(item) === owner || (owner === undefined && getItemOwner(item) === actor));
  return {
    world,
    dungeon,
    inventory,
    equipment,
    id,
    owner,
    current,
    timed: world.所有计时器.includes(item),
    flags: {
      x: item.x,
      y: item.y,
      已装备: item.已装备,
      装备槽位: item.装备槽位,
      是否被丢弃: item.是否被丢弃,
      isActive: item.isActive,
    },
    slots: [...equipment].filter(([, value]) => value === item),
    rejected: new Error('Exploration inventory operation changed'),
  };
}

function restoreTimer(tx, item) {
  const present = tx.world.所有计时器.includes(item);
  if (tx.timed && !present) tx.world.所有计时器.push(item);
  else if (!tx.timed && present) tx.world.所有计时器 = tx.world.所有计时器.filter((timer) => timer !== item);
}

export function collectWorldExplorationItem(runtime, actor, item, direct, effects) {
  if (
    busy.has(item) ||
    actor.inventory.get(item.唯一标识) === item ||
    runtime.players.list().some((other) => other !== actor && [...other.inventory.values()].includes(item)) ||
    [...actor.inventory.values()].filter((value) => !value.是否隐藏).length >= actor.inventoryCapacity
  )
    return false;
  const tx = capture(runtime, actor, item);
  busy.add(item);
  const rollback = () => {
    if (!tx.current()) return;
    if (tx.inventory.get(tx.id) === item) tx.inventory.delete(tx.id);
    if (tx.owner === undefined) {
      const record = getWorldExplorationRecord(runtime, item);
      if (record?.actor === actor) retireWorldExploration(record, true);
    }
    if (item.是否被丢弃 === false) item.是否被丢弃 = tx.flags.是否被丢弃;
    restoreTimer(tx, item);
  };
  try {
    const result = collectPlayerItem(actor, item, direct, effects);
    if (!result || !tx.current()) {
      rollback();
      return false;
    }
    return true;
  } catch (error) {
    rollback();
    throw error;
  } finally {
    busy.delete(item);
  }
}

/** Native placement can fail after the admission check; retain the exact private item on failure. */
export function dropWorldExplorationItem(runtime, actor, id, world, effects) {
  const item = actor.inventory.get(id);
  if (!item || busy.has(item)) return false;
  const tx = capture(runtime, actor, item);
  let placed = null,
    droppedAt = null;
  const rollback = () => {
    if (!tx.current()) return;
    if (placed && tx.dungeon[placed.y]?.[placed.x] === placed.cell && placed.cell.关联物品 === item) {
      placed.cell.关联物品 = placed.before.关联物品;
      for (const key of ['类型', '颜色索引'])
        if (placed.cell[key] === placed.written[key]) placed.cell[key] = placed.before[key];
    }
    if (!tx.inventory.has(id)) tx.inventory.set(id, item);
    for (const [slot, value] of tx.slots) if (!tx.equipment.has(slot)) tx.equipment.set(slot, value);
    const expected = { 已装备: false, 装备槽位: null, 是否被丢弃: true, isActive: false };
    const slotsRestored = tx.slots.every(([slot, value]) => tx.equipment.get(slot) === value);
    for (const key of Object.keys(expected))
      if ((slotsRestored || !['已装备', '装备槽位'].includes(key)) && item[key] === expected[key])
        item[key] = tx.flags[key];
    if (droppedAt) {
      for (const key of ['x', 'y']) if (item[key] === droppedAt[key]) item[key] = tx.flags[key];
    }
    restoreTimer(tx, item);
  };
  busy.add(item);
  try {
    const result = dropPlayerItem(actor, id, world, {
      ...effects,
      getOnDrop: (selected, value) => {
        const drop = effects.getOnDrop(selected, value);
        return function (x, y) {
          droppedAt = { x, y };
          return Reflect.apply(drop, this, [x, y]);
        };
      },
      getPlaceItem: (selected) => {
        const place = effects.getPlaceItem(selected);
        return (value, x, y) => {
          if (!tx.current()) throw tx.rejected;
          const cell = tx.dungeon[y]?.[x];
          const before = cell ? { 关联物品: cell.关联物品, 类型: cell.类型, 颜色索引: cell.颜色索引 } : {};
          placed = { cell, before, x, y, written: {} };
          const accepted = Reflect.apply(place, undefined, [value, x, y]);
          placed.written = { 类型: cell?.类型, 颜色索引: cell?.颜色索引 };
          if (!accepted || !tx.current() || tx.dungeon[y]?.[x] !== cell || cell?.关联物品 !== item)
            throw tx.rejected;
          return accepted;
        };
      },
    });
    if (!result || !tx.current()) {
      rollback();
      return false;
    }
    return true;
  } catch (error) {
    rollback();
    if (error === tx.rejected) return false;
    throw error;
  } finally {
    busy.delete(item);
  }
}
