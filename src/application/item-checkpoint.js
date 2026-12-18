import { interactWithCheckpoint } from '../features/items/checkpoint.js';
import { getLocalActor } from './actor-directory.js';

export const id = 'application/item-checkpoint';

const portsByRuntime = new WeakMap();
const localTargets = new WeakMap();

export function markLocalCheckpointInteractionTarget(item, prototype) {
  if (Object.getPrototypeOf(item) === prototype) localTargets.set(item, prototype.尝试互动);
}

export function isLocalCheckpointInteractionTarget(item) {
  return item != null && localTargets.has(item);
}

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Checkpoint operation requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Checkpoint operation requires this runtime local actor');
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  return {
    assertActor,
    effects: {
      notify(actor, ...args) {
        assertActor(actor);
        return runtime.rules.notifications.显示通知.call(void 0, ...args);
      },
      planCellEffect(actor, ...args) {
        assertActor(actor);
        return runtime.rules.effects.计划显示格子特效.call(void 0, ...args);
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function getLocalCheckpointInteractionForRuntime(runtime, actor, item) {
  assertLocalActor(runtime, actor);
  const method = item?.尝试互动;
  if (localTargets.get(item) !== method) return method;
  return (...args) => Reflect.apply(method, item, [actor, ...args]);
}

export function tryInteractCheckpointForRuntime(runtime, item, actor) {
  assertLocalActor(runtime, actor);
  return interactWithCheckpoint(actor, item, getPorts(runtime));
}
