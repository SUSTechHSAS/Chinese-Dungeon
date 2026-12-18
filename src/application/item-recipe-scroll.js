import { useRecipeScroll } from '../features/items/recipe-scroll.js';

import { destroyActorInventoryItem } from './player-items.js';
import { getLocalActor } from './actor-directory.js';
import { routesNativeRecipeScrollUse, useActorRecipeScroll } from './world-actor-recipe-scroll.js';

export const id = 'application/item-recipe-scroll';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Recipe-scroll use requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Recipe-scroll use requires this runtime local actor');
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  return {
    assertActor,
    game: {
      getDiscoveredRecipes(actor) {
        assertActor(actor);
        return runtime.state.game.已发现的程序生成配方;
      },
    },
    data: {
      getFusionRecipes(actor) {
        assertActor(actor);
        return runtime.data.融合配方列表;
      },
    },
    inventory: {
      destroyItem(actor, id, direct) {
        assertActor(actor);
        return destroyActorInventoryItem(runtime, actor, id, direct);
      },
    },
    effects: {
      notify(actor, ...args) {
        assertActor(actor);
        return runtime.rules.notifications.显示通知.call(void 0, ...args);
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function useRecipeScrollForRuntime(runtime, item, actor) {
  if (
    runtime.state.network?.联机模式 &&
    (runtime.session?.ready === false || runtime.session?.protocol?.enabled)
  )
    return false;
  if (routesNativeRecipeScrollUse(runtime, item)) {
    const result = useActorRecipeScroll(runtime, actor, item);
    return result.used === true ? true : result.value === 0 ? 0 : false;
  }
  assertLocalActor(runtime, actor);
  return useRecipeScroll(actor, item, getPorts(runtime));
}
