import { getLocalPlayerItemUse } from './player-item-use.js';
import { getLocalPlayerTargetQuery } from './player-navigation.js';
import { getLocalPlayerItemActorCallback } from './player-item-use.js';
import { burstPlayerWeapon, unequipPlayerSlot } from '../features/inventory/actor-equipment.js';
import { animateEquipmentSlot } from '../ui/inventory/equipment-slot-animation.js';
import { getLocalActor } from './actor-directory.js';
import { hasNativePlayerAuthority } from './network-player-lifecycle.js';
import { requestNativeEquipmentState } from './network-equipment-intent.js';

const localAdapters = new WeakMap();

function localEquipmentEffects(runtime) {
  if (!localAdapters.has(runtime)) {
    localAdapters.set(runtime, {
      getTargets: (actor) => getLocalPlayerTargetQuery(runtime, actor),
      getUseWeapon: (actor, item) => getLocalPlayerItemUse(runtime, actor, item),
      getTimeout: () => runtime.platform.setTimeout,
      getBurst: () => runtime.rules.equipment.执行连发攻击,
      getUnequip: (actor, item) => getLocalPlayerItemActorCallback(runtime, actor, item, '取消装备'),
      getNotify: () => runtime.rules.notifications.显示通知,
      getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
      getRefreshInventory: () => runtime.rules.inventory.更新背包显示,
      animateSlot: (actor, slot) => {
        animateEquipmentSlot(
          runtime.platform.document,
          slot,
          (callback, delay) => runtime.platform.setTimeout.call(void 0, callback, delay),
          actor.equipmentPage,
          actor.equipmentPageSize,
        );
      },
    });
  }
  return localAdapters.get(runtime);
}

export function burstLocalPlayerWeapon(runtime, weapon, count, current) {
  return burstPlayerWeapon(getLocalActor(runtime), weapon, count, current, localEquipmentEffects(runtime));
}

export function unequipLocalPlayerSlot(runtime, slot) {
  const actor = getLocalActor(runtime),
    session = runtime.session;
  if (
    runtime.state.network?.联机模式 === true &&
    (session?.protocol?.enabled === true || hasNativePlayerAuthority(runtime))
  ) {
    // A transport reset temporarily returns the protocol to v1, not local item authority.
    if (
      session?.protocol?.enabled !== true ||
      session.ready === false ||
      session.transport?.connected === false
    )
      return false;
    const item = actor.equipment.get(slot);
    if (item?.唯一标识 == null) return false;
    const id = String(item.唯一标识);
    if (!id) return false;
    // Submission is not an unequip receipt. Only the Host's private state may clear the slot.
    return requestNativeEquipmentState(runtime, item, false);
  }
  return unequipPlayerSlot(actor, slot, localEquipmentEffects(runtime));
}
