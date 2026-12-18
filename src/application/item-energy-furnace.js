import { useEnergyFurnace } from '../features/items/energy-furnace.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { getLocalActor } from './actor-directory.js';
import { routesNativeConsumable, useActorConsumable } from './world-actor-consumables.js';

export const id = 'application/item-energy-furnace';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Energy furnace use requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Energy furnace use requires this runtime local actor');
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  return {
    assertActor,
    spendEnergy(actor, amount) {
      assertActor(actor);
      return runtime.rules.energy.扣除能量.call(void 0, amount);
    },
    getActiveEquipment(actor) {
      assertActor(actor);
      // The explicit identity check above is the ownership boundary; this preserves
      // the legacy local-context query shape after that check has succeeded.
      return getActiveEquipment(getLocalActor(runtime));
    },
    getItemName(actor, item) {
      assertActor(actor);
      return item.获取名称.call(item);
    },
    log(actor, ...args) {
      assertActor(actor);
      return runtime.rules.notifications.添加日志.call(void 0, ...args);
    },
    notify(actor, ...args) {
      assertActor(actor);
      return runtime.rules.notifications.显示通知.call(void 0, ...args);
    },
    refreshEquipment(actor) {
      assertActor(actor);
      return runtime.rules.equipment.更新装备显示.call(void 0);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function useEnergyFurnaceForRuntime(runtime, item, actor) {
  if (routesNativeConsumable(runtime, item)) return useActorConsumable(runtime, actor, item).used;
  assertLocalActor(runtime, actor);
  return useEnergyFurnace(actor, item, getPorts(runtime));
}
