import { assertItemOwner } from '../items/ownership.js';
import { captureItemMergeReceipt, recordItemAdmission } from './collection-receipt.js';

function emitPickup(actor, effects) {
  effects.getEvent(actor).call(void 0, '玩家拾起物品', { x: actor.position.x, y: actor.position.y });
  effects.getRefreshInventory(actor).call(void 0);
  effects.getRefreshEquipment(actor).call(void 0);
}

function mergeCollectedItem(actor, existing, incoming, direct, effects) {
  assertItemOwner(actor, existing);
  assertItemOwner(actor, incoming);
  if (existing && existing.堆叠数量 < existing.最大堆叠数量) {
    const record = captureItemMergeReceipt(actor, incoming, existing);
    // An exact fit is already collected; only a real remainder needs another capacity check.
    if (existing.堆叠数量 + incoming.堆叠数量 > existing.最大堆叠数量) {
      incoming.堆叠数量 -= existing.最大堆叠数量 - existing.堆叠数量;
      existing.堆叠数量 = existing.最大堆叠数量;
      record?.();
      // Recursion is deliberately live and still runs the collection hook again.
      return { handled: true, result: effects.getCollect(actor).call(void 0, incoming, direct) };
    }
    existing.堆叠数量 += incoming.堆叠数量;
    record?.();
    emitPickup(actor, effects);
    assertItemOwner(actor, incoming);
    if (!direct) effects.getCollectionEffect(actor).call(void 0, incoming, effects.textMode());
    return { handled: true, result: true };
  }
  return { handled: false };
}

/** The receiver token belongs to the adapter: a player context need not impersonate legacy '玩家'. */
export function collectPlayerItem(actor, item, direct, effects) {
  assertItemOwner(actor, item);
  if (!item) return;
  // Plain world objects (stairs) have no collection hook. v1535 called it unconditionally, so
  // interacting with such an object threw before its own 使用 could run.
  const onCollect = effects.getOnCollect(actor, item);
  const accepted =
    typeof onCollect === 'function'
      ? Reflect.apply(onCollect, item, [effects.collectTarget(actor), actor])
      : undefined;
  assertItemOwner(actor, item);
  if (!accepted && effects.getOnCollect(actor, item)) return false;
  assertItemOwner(actor, item);
  if (!item.能否拾起) return false;
  const existing = [...actor.inventory.values()].find((candidate) => {
    assertItemOwner(actor, candidate);
    const compatible = Reflect.apply(effects.getCanStack(actor, candidate), candidate, [item]);
    assertItemOwner(actor, candidate);
    assertItemOwner(actor, item);
    return compatible;
  });
  effects.playCollectSound(actor);
  const merge = mergeCollectedItem(actor, existing, item, direct, effects);
  if (merge.handled) return merge.result;
  if (
    [...actor.inventory.values()].reduce((sum, entry) => {
      assertItemOwner(actor, entry);
      return sum + (entry.是否隐藏 ? 0 : 1);
    }, 0) >= actor.inventoryCapacity
  ) {
    effects.getRefreshInventory(actor).call(void 0);
    effects.getRefreshEquipment(actor).call(void 0);
    effects.getNotify(actor).call(void 0, '背包已满！', '错误');
    return false;
  }
  assertItemOwner(actor, item);
  if (item.堆叠数量 > 0) {
    item.是否被丢弃 = false;
    actor.inventory.set(item.唯一标识, item);
    recordItemAdmission(actor, item);
    effects.adoptCollectedItem?.(actor, item);
    assertItemOwner(actor, item);
    effects
      .getLog(actor)
      .call(void 0, `已收集物品 ${Reflect.apply(effects.getItemName(actor, item), item, [])}`, '信息');
  }
  emitPickup(actor, effects);
  assertItemOwner(actor, item);
  if (!direct)
    effects.getCollectionEffect(actor).call(void 0, item, effects.textMode() || effects.terminalMode());
  return true;
}

function removePetEquipment(actor, target, effects) {
  const carried = [...actor.inventory.values()];
  const pets = effects.getDeployedPets?.(actor)?.filter((pet) => !carried.includes(pet)) ?? [];
  [...carried, ...pets].forEach((item) => {
    assertItemOwner(actor, item);
    if (item instanceof effects.getPetType()) {
      for (const slot in item.自定义数据.get('装备')) {
        if (item.自定义数据.get('装备')[slot] === target) {
          item.自定义数据.get('装备')[slot] = null;
          Reflect.apply(effects.getRefreshPet(actor, item), item, []);
          assertItemOwner(actor, item);
        }
      }
    }
  });
}

export function destroyPlayerItem(actor, id, direct, effects) {
  const item = actor.inventory.get(id);
  assertItemOwner(actor, item);
  if (!direct) {
    const confirmed = effects.getConfirm(actor).call(void 0, '确定要销毁这个物品吗？');
    assertItemOwner(actor, item);
    if (!confirmed) return false;
  }
  if (!item) return false;
  const element = effects.getDisplayElement(actor, item);
  assertItemOwner(actor, item);
  effects.hideTooltip(actor);
  assertItemOwner(actor, item);
  effects.animateRemoval(actor, item, element, direct);
  assertItemOwner(actor, item);
  const destroyed = Reflect.apply(effects.getDestroyItem(actor, item), item, []);
  assertItemOwner(actor, item);
  if (destroyed) {
    removePetEquipment(actor, item, effects);
    assertItemOwner(actor, item);
    if (item.装备槽位) actor.equipment.delete(item.装备槽位);
    actor.inventory.delete(id);
    effects.getRefreshInventory(actor).call(void 0);
    effects.getRefreshEquipment(actor).call(void 0);
  }
  // v1535 acknowledges the request even if the item's own safe-destroy returns false.
  return true;
}
