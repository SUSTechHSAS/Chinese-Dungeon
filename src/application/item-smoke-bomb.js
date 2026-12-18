import { useSmokeBomb } from '../features/items/smoke-bomb.js';
import { destroyActorInventoryItem } from './player-items.js';
import { getLocalActor } from './actor-directory.js';
import { routesNativeConsumable, useActorConsumable } from './world-actor-consumables.js';

export const id = 'application/item-smoke-bomb';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Smoke bomb use requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Smoke bomb use requires this runtime local actor');
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  return {
    assertActor,
    world: {
      size(actor) {
        assertActor(actor);
        return runtime.state.world.地牢大小;
      },
    },
    placement: {
      isAvailable(actor, x, y, ignoreMonsters) {
        assertActor(actor);
        return runtime.rules.placement.位置是否可用.call(void 0, x, y, ignoreMonsters);
      },
      placeItem(actor, item, x, y) {
        assertActor(actor);
        return runtime.rules.placement.放置物品到单元格.call(void 0, item, x, y);
      },
    },
    createSmoke(actor, configuration) {
      assertActor(actor);
      return new runtime.types.烟雾(configuration);
    },
    discardSmoke(actor, smoke) {
      assertActor(actor);
      const timers = runtime.state.world.所有计时器;
      if (Array.isArray(timers))
        for (let index = timers.length - 1; index >= 0; index--)
          if (timers[index] === smoke) timers.splice(index, 1);
    },
    random(actor) {
      assertActor(actor);
      return runtime.state.game.prng.call(void 0);
    },
    notify(actor, ...args) {
      assertActor(actor);
      return runtime.rules.notifications.显示通知.call(void 0, ...args);
    },
    destroyItem(actor, idValue, direct) {
      assertActor(actor);
      return destroyActorInventoryItem(runtime, actor, idValue, direct);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function useSmokeBombForRuntime(runtime, item, actor) {
  if (routesNativeConsumable(runtime, item)) return useActorConsumable(runtime, actor, item).used;
  assertLocalActor(runtime, actor);
  return useSmokeBomb(actor, item, getPorts(runtime));
}
