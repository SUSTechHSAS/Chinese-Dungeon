import { runActorInventoryOperation } from './player-items.js';
import { useBookshelf } from '../features/items/bookshelf.js';
import { getLocalActor } from './actor-directory.js';

export const id = 'application/item-bookshelf';

const portsByRuntime = new WeakMap();
const localTargets = new WeakMap();

export function markLocalBookshelfInteractionTarget(item, prototype) {
  if (Object.getPrototypeOf(item) === prototype) localTargets.set(item, prototype.尝试互动);
}

export function isLocalBookshelfInteractionTarget(item) {
  return item != null && localTargets.has(item);
}

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Bookshelf operation requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Bookshelf operation requires this runtime local actor');
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  return {
    assertActor,
    random(actor) {
      assertActor(actor);
      return runtime.state.game.prng;
    },
    world: {
      getScrollPool(actor) {
        assertActor(actor);
        return runtime.state.world.物品池['卷轴'];
      },
    },
    game: {
      getGeneratedRecipes(actor) {
        assertActor(actor);
        return runtime.state.game.程序生成配方列表;
      },
      getDiscoveredRecipes(actor) {
        assertActor(actor);
        return runtime.state.game.已发现的程序生成配方;
      },
    },
    inventory: {
      collect(actor, item, direct) {
        assertActor(actor);
        return runActorInventoryOperation(runtime, actor, 'collectItem', item, direct);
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

export function getLocalBookshelfInteractionForRuntime(runtime, actor, item) {
  assertLocalActor(runtime, actor);
  const method = item?.尝试互动;
  if (localTargets.get(item) !== method) return method;
  return (...args) => Reflect.apply(method, item, [actor, ...args]);
}

export function useBookshelfForRuntime(runtime, item, actor) {
  assertLocalActor(runtime, actor);
  return useBookshelf(actor, item, getPorts(runtime));
}
