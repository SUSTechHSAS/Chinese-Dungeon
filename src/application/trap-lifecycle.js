import { triggerTrapCollection } from '../features/world/trap-lifecycle.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';

const localPortsByRuntime = new WeakMap();

function getLocalPorts(runtime) {
  if (!localPortsByRuntime.has(runtime)) {
    localPortsByRuntime.set(runtime, {
      notify: (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
      planCellEffects: (...args) => runtime.rules.effects.计划显示格子特效.call(void 0, ...args),
      draw: () => runtime.rules.renderer.绘制.call(void 0),
    });
  }
  return localPortsByRuntime.get(runtime);
}

export function triggerTrapCollectionForRuntime(runtime, trap, enteredBy, actor) {
  if (enteredBy === '玩家' && actor && actor !== getLocalActor(runtime) && !isWorldActor(runtime, actor))
    throw new TypeError('Trap collection requires this runtime local actor');
  // Another player's trap still marks and draws the trap; "你触发了…" is the local player's line.
  const ports = isWorldActor(runtime, actor)
    ? { ...getLocalPorts(runtime), notify: () => undefined }
    : getLocalPorts(runtime);
  return triggerTrapCollection(enteredBy, actor, trap, ports);
}
