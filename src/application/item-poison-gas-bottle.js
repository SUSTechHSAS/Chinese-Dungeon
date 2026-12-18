import { usePoisonGasBottle } from '../features/items/poison-gas-bottle.js';
import { destroyActorInventoryItem } from './player-items.js';
import { getLocalActor } from './actor-directory.js';
import { routesNativeConsumable, useActorConsumable } from './world-actor-consumables.js';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Poison gas bottle use requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Poison gas bottle use requires this runtime local actor');
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  return {
    assertActor,
    world: {
      get timers() {
        return runtime.state.world.所有计时器;
      },
    },
    placement: {
      isAvailable(x, y, ignoreMonsters) {
        return runtime.rules.placement.位置是否可用.call(void 0, x, y, ignoreMonsters);
      },
      placeItem(item, x, y) {
        return runtime.rules.placement.放置物品到单元格.call(void 0, item, x, y);
      },
    },
    createGas(actor, configuration) {
      assertActor(actor);
      return new runtime.types.毒气(configuration);
    },
    inventory: {
      destroyItem(actor, id, direct) {
        assertActor(actor);
        return destroyActorInventoryItem(runtime, actor, id, direct);
      },
      refresh(actor) {
        assertActor(actor);
        return runtime.rules.inventory.更新背包显示.call(void 0);
      },
    },
    equipment: {
      refresh(actor) {
        assertActor(actor);
        return runtime.rules.equipment.更新装备显示.call(void 0);
      },
    },
    notifications: {
      notify(actor, ...args) {
        assertActor(actor);
        return runtime.rules.notifications.显示通知.call(void 0, ...args);
      },
    },
    render() {
      return runtime.rules.renderer.绘制.call(void 0);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function usePoisonGasBottleForRuntime(runtime, item, actor) {
  if (routesNativeConsumable(runtime, item)) return useActorConsumable(runtime, actor, item).used;
  assertLocalActor(runtime, actor);
  return usePoisonGasBottle(actor, item, getPorts(runtime));
}
