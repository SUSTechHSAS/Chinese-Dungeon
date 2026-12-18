import { assertItemOwner } from '../items/ownership.js';

/** Inventory state only. Item-specific activation/cleanup remains an explicit callback. */
export function equipPlayerItem(actor, item) {
  assertItemOwner(actor, item);
  if (item.已装备) return false;
  const slot =
    Array.from({ length: actor.equipmentPageSize }, (_, index) => index + 1).find(
      (id) => !actor.equipment.has(id + actor.equipmentPage * actor.equipmentPageSize),
    ) +
    actor.equipmentPage * actor.equipmentPageSize;
  if (slot) {
    assertItemOwner(actor, item);
    item.已装备 = true;
    item.装备槽位 = slot;
    actor.equipment.set(item.装备槽位, item);
    return true;
  }
  return false;
}

export function unequipPlayerItem(actor, item) {
  assertItemOwner(actor, item);
  if (!item.已装备) return false;
  actor.equipment.delete(item.装备槽位);
  assertItemOwner(actor, item);
  item.已装备 = false;
  item.装备槽位 = null;
  return true;
}

export function clearPlayerItem(actor, item, effects) {
  assertItemOwner(actor, item);
  Reflect.apply(effects.getUnequip(actor, item), item, [actor]);
  assertItemOwner(actor, item);
  item.自定义数据.clear();
  assertItemOwner(actor, item);
  item.唯一标识 = null;
  return true;
}
