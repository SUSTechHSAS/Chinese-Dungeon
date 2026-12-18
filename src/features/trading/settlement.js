import { assertItemOwner } from '../items/ownership.js';

/**
 * The explorer's sale is a write-side rule, not a window concern.  It keeps the
 * original admission calculation and commit order, while every player-owned
 * collection is addressed through the supplied actor and ports.
 */
export function settleAcquisitionSale(actor, item, price, npc, ports) {
  if (!actor || typeof actor !== 'object') throw new TypeError('Trading settlement actor is required');
  if (!ports || typeof ports !== 'object') throw new TypeError('Trading settlement ports are required');

  assertItemOwner(actor, item);
  const potentialEmptySlots = item.堆叠数量 === 1 ? 1 : 0;
  const getInventory = ports.getInventory || ((selected) => selected.inventory);
  const currentItemCount = [...getInventory(actor).values()].reduce((sum, entry) => {
    assertItemOwner(actor, entry);
    return sum + (entry.是否隐藏 ? 0 : 1);
  }, 0);
  const projectedItemCount = currentItemCount - potentialEmptySlots;

  const goldItem = [...getInventory(actor).values()].find((entry) => {
    assertItemOwner(actor, entry);
    return ports.isGold(actor, entry);
  });
  const maxStack = ports.getMaxStack(actor);
  let requiredGoldSlots = 0;
  if (goldItem) {
    assertItemOwner(actor, goldItem);
    const stackSpace = maxStack - goldItem.堆叠数量;
    const remainingGold = price - Math.min(price, stackSpace);
    if (remainingGold > 0) requiredGoldSlots = Math.ceil(remainingGold / maxStack);
  } else {
    requiredGoldSlots = Math.ceil(price / maxStack);
  }

  if (projectedItemCount + requiredGoldSlots > actor.inventoryCapacity)
    return { success: false, reason: 'capacity' };

  assertItemOwner(actor, item);
  if (item.堆叠数量 > 1) {
    item.堆叠数量 -= 1;
  } else {
    const inventory = getInventory(actor);
    const deleteInventory = inventory.delete;
    const itemId = item.唯一标识;
    Reflect.apply(deleteInventory, inventory, [itemId]);
    if (item.已装备) {
      const equipment = actor.equipment;
      const deleteEquipment = equipment.delete;
      const slot = item.装备槽位;
      Reflect.apply(deleteEquipment, equipment, [slot]);
      item.已装备 = false;
      item.装备槽位 = null;
    }
  }

  const gold = ports.createGold(actor, price);
  ports.collectItem(actor, gold, true);
  const dataForSet = npc.自定义数据;
  const setTrades = dataForSet.set;
  const dataForGet = npc.自定义数据;
  const getTrades = dataForGet.get;
  const trades = Reflect.apply(getTrades, dataForGet, ['交易次数']);
  Reflect.apply(setTrades, dataForSet, ['交易次数', trades - 1]);
  return { success: true };
}
