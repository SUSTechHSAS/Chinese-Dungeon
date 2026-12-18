import { useFirstAidBandage } from '../features/items/first-aid-bandage.js';
import { destroyActorInventoryItem } from './player-items.js';
import { getLocalActor } from './actor-directory.js';
import { routesNativeConsumable, useActorConsumable } from './world-actor-consumables.js';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('First-aid bandage use requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('First-aid bandage use requires this runtime local actor');
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  return {
    assertActor,
    destroyItem(actor, id, direct) {
      assertActor(actor);
      return destroyActorInventoryItem(runtime, actor, id, direct);
    },
    notify(actor, ...args) {
      assertActor(actor);
      return runtime.rules.notifications.显示通知.call(void 0, ...args);
    },
    refreshInventory(actor) {
      assertActor(actor);
      return runtime.rules.inventory.更新背包显示.call(void 0);
    },
    refreshEquipment(actor) {
      assertActor(actor);
      return runtime.rules.equipment.更新装备显示.call(void 0);
    },
    showHud(actor) {
      assertActor(actor);
      return runtime.rules.input.触发HUD显示.call(void 0);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function useFirstAidBandageForRuntime(runtime, item, actor) {
  if (routesNativeConsumable(runtime, item)) return useActorConsumable(runtime, actor, item).used;
  assertLocalActor(runtime, actor);
  return useFirstAidBandage(actor, item, getPorts(runtime));
}
