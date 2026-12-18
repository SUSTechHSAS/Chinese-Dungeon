import { canKeyInteract, canMasterKeyInteract, tryUnlockDoor } from '../features/player/door-unlock.js';
import { getLocalActor } from './actor-directory.js';

export const id = 'application/door-interaction';

const portsByRuntime = new WeakMap();
const keyTargetsByRuntime = new WeakMap();
const doorTargetsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Door operation requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Door operation requires this runtime local actor');
}

function markTarget(registry, runtime, item, prototype, name) {
  if (Object.getPrototypeOf(item) !== prototype) return;
  let targets = registry.get(runtime);
  if (!targets) {
    targets = new WeakMap();
    registry.set(runtime, targets);
  }
  targets.set(item, prototype[name]);
}

export function markLocalKeyInteractionTarget(runtime, item, prototype = Object.getPrototypeOf(item)) {
  markTarget(keyTargetsByRuntime, runtime, item, prototype, '可交互目标');
}

export function markLocalDoorUnlockTarget(runtime, door, prototype = Object.getPrototypeOf(door)) {
  markTarget(doorTargetsByRuntime, runtime, door, prototype, '尝试解锁');
}

export function isLocalKeyInteractionTarget(runtime, item) {
  return keyTargetsByRuntime.get(runtime)?.has(item) === true;
}

export function isLocalDoorUnlockTarget(runtime, door) {
  return doorTargetsByRuntime.get(runtime)?.has(door) === true;
}

function createPorts(runtime) {
  return {
    assertActor: (actor) => assertLocalActor(runtime, actor),
    world: {
      getFloor: (actor) => {
        assertLocalActor(runtime, actor);
        return runtime.state.world.当前层数;
      },
    },
    keys: {
      canInteract: (actor, key, door) => {
        assertLocalActor(runtime, actor);
        const method = isLocalKeyInteractionTarget(runtime, key)
          ? getLocalKeyInteractionForRuntime(runtime, actor, key)
          : key?.可交互目标;
        return Reflect.apply(method, key, [door]);
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

function registeredMethod(registry, runtime, item) {
  return registry.get(runtime)?.get(item) ?? null;
}

/** Preserve replaced methods while binding unchanged local key methods to the actor. */
export function getLocalKeyInteractionForRuntime(runtime, actor, key) {
  assertLocalActor(runtime, actor);
  const method = key?.可交互目标;
  const registered = registeredMethod(keyTargetsByRuntime, runtime, key);
  if (registered !== method) return method;
  return (door) => Reflect.apply(method, key, [door, actor]);
}

/** Preserve replaced methods while binding unchanged local door methods to the actor. */
export function getLocalDoorUnlockForRuntime(runtime, actor, door) {
  assertLocalActor(runtime, actor);
  const method = door?.尝试解锁;
  const registered = registeredMethod(doorTargetsByRuntime, runtime, door);
  if (registered !== method) return method;
  return (inventory) => Reflect.apply(method, door, [actor, inventory]);
}

export function canInteractWithKeyForRuntime(runtime, key, actor, door) {
  assertLocalActor(runtime, actor);
  return canKeyInteract(actor, key, door, getPorts(runtime));
}

export function canMasterKeyInteractForRuntime(runtime, key, actor, door) {
  assertLocalActor(runtime, actor);
  return canMasterKeyInteract(actor, door, getPorts(runtime));
}

export function notifyKeyUseForRuntime(runtime) {
  return runtime.rules.notifications.显示通知.call(void 0, '请使用互动键来使用钥匙', '错误');
}

export function tryUnlockDoorForRuntime(runtime, door, actor, inventory) {
  assertLocalActor(runtime, actor);
  return tryUnlockDoor(actor, door, inventory ?? actor.inventory, getPorts(runtime));
}
