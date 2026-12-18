import { tryInteractFence, removeFence } from '../features/world/fences.js';
import { getLocalActor } from './actor-directory.js';
import { runtimeDateNow } from './runtime-clock.js';

export const id = 'application/fences';

const portsByRuntime = new WeakMap();
const localTargetsByRuntime = new WeakMap();

export function markLocalFenceInteractionTarget(runtime, item, prototype = Object.getPrototypeOf(item)) {
  if (Object.getPrototypeOf(item) !== prototype) return;
  let targets = localTargetsByRuntime.get(runtime);
  if (!targets) {
    targets = new WeakMap();
    localTargetsByRuntime.set(runtime, targets);
  }
  targets.set(item, prototype.尝试互动);
}

export function getTargetFence(runtime, origin, dx, dy) {
  const Fence = runtime.types?.栅栏;
  if (typeof Fence !== 'function' || (!dx && !dy)) return null;
  const item = runtime.state.world?.地牢?.[origin.y + Math.sign(dy)]?.[origin.x + Math.sign(dx)]?.关联物品;
  return item instanceof Fence ? item : null;
}

export function targetsFence(runtime, origin, dx, dy) {
  return getTargetFence(runtime, origin, dx, dy) !== null;
}

export function isLocalFenceInteractionTarget(runtime, item) {
  return localTargetsByRuntime.get(runtime)?.has(item) === true;
}

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Fence interaction requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Fence interaction requires this runtime local actor');
}

function createPorts(runtime) {
  const world = {};
  Object.defineProperty(world, 'dungeon', { get: () => runtime.state.world.地牢 });
  const data = { cellTypes: {} };
  Object.defineProperty(data.cellTypes, 'item', { get: () => runtime.data.单元格类型.物品 });

  return {
    assertActor: (actor) => assertLocalActor(runtime, actor),
    world,
    data,
    pathfinding: {
      getMoveDirection: (actor) => {
        assertLocalActor(runtime, actor);
        return runtime.rules.pathfinding.获取移动方向;
      },
    },
    effects: {
      getNotify: (actor) => {
        assertLocalActor(runtime, actor);
        return runtime.rules.notifications.显示通知;
      },
      getRender: () => runtime.rules.renderer.绘制,
    },
    turns: {
      process: (actor) => {
        assertLocalActor(runtime, actor);
        return runtime.rules.turns.处理回合逻辑.call(void 0);
      },
    },
    now: () => runtimeDateNow(runtime),
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

function registeredInteraction(runtime, item) {
  return localTargetsByRuntime.get(runtime)?.get(item) ?? null;
}

/** Preserve an overridden method's receiver/arguments while binding reviewed fences to actor. */
export function getLocalFenceInteractionForRuntime(runtime, actor, item) {
  assertLocalActor(runtime, actor);
  const method = item?.尝试互动;
  const registered = registeredInteraction(runtime, item);
  if (registered !== method) return method;
  return (...args) => Reflect.apply(method, item, [actor, ...args]);
}

export function tryInteractFenceForRuntime(runtime, item, actor) {
  assertLocalActor(runtime, actor);
  return tryInteractFence(actor, item, getPorts(runtime));
}

/** World-only cleanup used by fire and flamethrower lifecycles. */
export function removeFenceForRuntime(runtime, item) {
  return removeFence(item, getPorts(runtime));
}
