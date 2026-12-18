/**
 * Player-scoped fusion staging rules.
 *
 * Recipe matching/execution remains in fusion.js (statements 699/700).  This
 * module owns only the staging area mutations and delegates presentation and
 * recipe refreshes through explicit ports.  The fusion slots are still the
 * existing runtime state, while inventory ownership comes from the actor.
 */
import { assertItemOwner } from '../items/ownership.js';
import { withItemCollectionReceipt } from '../inventory/collection-receipt.js';
import {
  deactivateFusionItem,
  getFusionSlotElement,
  hideFusionTooltip,
} from '../../ui/crafting/fusion-staging.js';

function invoke(callback, receiver, ...args) {
  return Reflect.apply(callback, receiver, args);
}

const goldWithdrawals = new WeakSet();

function refresh(
  ports,
  actor,
  { recipe = true, window = true, inventory = true, equipment = true, windowFirst = false } = {},
) {
  if (windowFirst && window) invoke(ports.refreshWindow, ports.legacyReceiver, actor);
  if (recipe) invoke(ports.refreshRecipe, ports.legacyReceiver);
  if (!windowFirst && window) invoke(ports.refreshWindow, ports.legacyReceiver, actor);
  if (inventory) invoke(ports.refreshInventory, ports.legacyReceiver);
  if (equipment) invoke(ports.refreshEquipment, ports.legacyReceiver);
}

export function addFusionItem(actor, ports, item, startElement) {
  assertItemOwner(actor, item);
  if (ports.network.online) {
    invoke(ports.session.send, ports.session, 'playerAction', {
      type: 'fuseAdd',
      id: item.唯一标识.toString(),
    });
  }
  if (!item) return;

  const targetSlotIndex = ports.fusion.items.findIndex((slot) => slot === null);
  if (targetSlotIndex === -1) {
    invoke(ports.notify, ports.legacyReceiver, '融合区已满！', '错误');
    return;
  }

  if (item instanceof ports.types.gold) {
    let goldSlotIndex = -1;
    for (let i = 0; i < 4; i++) {
      const itemInSlot = ports.fusion.items[i];
      if (
        itemInSlot === null ||
        (itemInSlot instanceof ports.types.gold && ports.fusion.goldQuantities[i] < ports.data.maxStack)
      ) {
        goldSlotIndex = i;
        break;
      }
    }
    if (goldSlotIndex === -1) {
      invoke(ports.notify, ports.legacyReceiver, '融合区已满或无合适槽位！', '错误');
      return;
    }
    item.堆叠数量--;
    if (ports.fusion.items[goldSlotIndex] === null) ports.fusion.items[goldSlotIndex] = item;
    ports.fusion.goldQuantities[goldSlotIndex]++;
    if (item.堆叠数量 <= 0) {
      actor.inventory.delete(item.唯一标识);
      if (item.装备槽位) invoke(ports.getUnequip ? ports.getUnequip(item) : item.取消装备, item);
    }
    const getTarget = () => getFusionSlotElement(ports.document, goldSlotIndex);
    invoke(ports.animate, ports.legacyReceiver, startElement, getTarget);
  } else {
    if (item.堆叠数量 > 1) {
      item.堆叠数量--;
      const removed = invoke(ports.cloneItem, ports.legacyReceiver, item);
      removed.堆叠数量 = 1;
      removed.实际唯一标识 = item.唯一标识;
      ports.fusion.items[targetSlotIndex] = removed;
    } else {
      actor.inventory.delete(item.唯一标识);
      if (item.装备槽位) invoke(ports.getUnequip ? ports.getUnequip(item) : item.取消装备, item);
      item.实际唯一标识 = item.唯一标识;
      ports.fusion.items[targetSlotIndex] = item;
    }
    const getTarget = () => getFusionSlotElement(ports.document, targetSlotIndex);
    invoke(ports.animate, ports.legacyReceiver, startElement, getTarget);
  }

  item.isActive = false;
  deactivateFusionItem(item);
  hideFusionTooltip(ports.document);
  if (ports.commandLine && !ports.gsapAvailable) {
    invoke(ports.schedule, ports.legacyReceiver, () => refresh(ports, actor, { windowFirst: true }), 320);
  } else refresh(ports, actor, { windowFirst: true });
}

export function removeFusionItem(actor, ports, slotIndex) {
  if (ports.network.online) {
    invoke(ports.session.send, ports.session, 'playerAction', { type: 'fuseRemove', index: slotIndex });
  }
  const item = ports.fusion.items[slotIndex];
  if (item === null) return;
  assertItemOwner(actor, item);

  hideFusionTooltip(ports.document);
  if (item instanceof ports.types.gold) {
    const amount = ports.fusion.goldQuantities[slotIndex] || 0;
    if (amount > 0) {
      if (goldWithdrawals.has(actor)) return;
      const slots = ports.fusion.items,
        quantities = ports.fusion.goldQuantities;
      let receipt;
      goldWithdrawals.add(actor);
      try {
        const incoming = new ports.types.gold({ 数量: amount });
        receipt = ports.collectGoldWithReceipt
          ? invoke(ports.collectGoldWithReceipt, ports.legacyReceiver, incoming)
          : withItemCollectionReceipt(actor, incoming, () =>
              invoke(ports.collectItem, ports.legacyReceiver, incoming, true),
            );
        // Full admission or a partial stack prefix is real even if subsequent presentation
        // returns false. Keep only the undelivered quantity and never clear a replaced slot.
        if (
          ports.fusion.items === slots &&
          ports.fusion.goldQuantities === quantities &&
          slots[slotIndex] === item &&
          Number.isFinite(quantities[slotIndex]) &&
          quantities[slotIndex] >= receipt.received
        ) {
          quantities[slotIndex] -= receipt.received;
          if (quantities[slotIndex] === 0) slots[slotIndex] = null;
        }
      } finally {
        goldWithdrawals.delete(actor);
      }
      if (receipt.error) throw receipt.error;
      if (receipt.received < amount)
        invoke(ports.notify, ports.legacyReceiver, '背包已满，无法取回！', '错误');
    } else {
      ports.fusion.items[slotIndex] = null;
    }
  } else {
    ports.fusion.items[slotIndex] = null;
    const collected = invoke(ports.collectItem, ports.legacyReceiver, item, true);
    if (!collected) {
      ports.fusion.items[slotIndex] = item;
      invoke(ports.notify, ports.legacyReceiver, '背包已满，无法取回！', '错误');
    }
  }

  refresh(ports, actor);
}

export function clearFusionArea(actor, ports) {
  for (let i = 0; i < ports.fusion.items.length; i++) {
    if (
      ports.fusion.items[i] !== null &&
      actor.inventory.get(ports.fusion.items[i]) instanceof ports.types.gold
    ) {
      const amount = ports.fusion.goldQuantities[i];
      if (amount > 0)
        invoke(ports.collectItem, ports.legacyReceiver, new ports.types.gold({ 数量: amount }), true);
      actor.inventory.get(ports.fusion.items[i]).是否隐藏 = false;
      ports.fusion.goldQuantities[i] = 0;
      ports.fusion.items[i] = null;
    } else if (ports.fusion.items[i] !== null) {
      removeFusionItem(actor, ports, i);
    }
  }
  ports.fusion.result = null;
  invoke(ports.refreshWindow, ports.legacyReceiver, actor);
  invoke(ports.refreshInventory, ports.legacyReceiver);
}
