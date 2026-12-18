import { useTimeCompass } from '../features/items/time-compass.js';
import { destroyActorInventoryItem } from './player-items.js';
import { getLocalActor } from './actor-directory.js';
import { routesNativeTimeCompassUse, useActorTimeCompass } from './world-actor-time-compass.js';

export const id = 'application/item-time-compass';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Time compass use requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Time compass use requires this runtime local actor');
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  return {
    assertActor,
    spendEnergy(actor, amount) {
      assertActor(actor);
      return runtime.rules.energy.扣除能量.call(void 0, amount);
    },
    getWorld(actor) {
      assertActor(actor);
      return runtime.state.world;
    },
    destroyItem(actor, itemId, direct) {
      assertActor(actor);
      return destroyActorInventoryItem(runtime, actor, itemId, direct);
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

export function useTimeCompassForRuntime(runtime, item, actor) {
  if (
    runtime.state.network?.联机模式 &&
    (runtime.session?.ready === false || runtime.session?.protocol?.enabled)
  )
    return false;
  if (routesNativeTimeCompassUse(runtime, item))
    return useActorTimeCompass(runtime, actor, item).used === true;
  assertLocalActor(runtime, actor);
  return useTimeCompass(actor, item, getPorts(runtime));
}
