import { interactWithSign, showSign } from '../features/items/sign.js';
import { closeSignPopup, createSignElementPorts, showSignPopup } from '../ui/items/sign.js';
import { getLocalActor } from './actor-directory.js';

export const id = 'application/item-sign';

const portsByRuntime = new WeakMap();
const localTargets = new WeakMap();

export function markLocalSignInteractionTarget(item, prototype) {
  if (Object.getPrototypeOf(item) !== prototype) return;
  localTargets.set(item, {
    interact: prototype.尝试互动,
    show: prototype.显示内容,
  });
}

export function isLocalSignInteractionTarget(item) {
  return item != null && localTargets.has(item);
}

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Sign operation requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Sign operation requires this runtime local actor');
}

function createPorts(runtime) {
  return {
    assertActor: (actor) => assertLocalActor(runtime, actor),
    effects: {
      getNotify: () => runtime.rules.notifications.显示通知,
      getLog: () => runtime.rules.notifications.添加日志,
      getLargeText: () => runtime.rules.effects.显示屏显大文字,
      getRender: () => runtime.rules.renderer.绘制,
    },
    ui: {
      ...createSignElementPorts(() => runtime.platform.document),
      requestAnimationFrame: (callback) => runtime.platform.requestAnimationFrame.call(void 0, callback),
      setTimeout: (callback, delay) => runtime.platform.setTimeout.call(void 0, callback, delay),
      showPopup(content, onClose) {
        return showSignPopup(content, onClose, this);
      },
      closePopup(overlay, onAfterHide) {
        closeSignPopup(overlay, onAfterHide, this);
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

function getRegisteredMethod(item, name) {
  return localTargets.get(item)?.[name] ?? null;
}

function getActorAwareMethod(runtime, actor, item, property, registeredName) {
  assertLocalActor(runtime, actor);
  const method = item?.[property];
  if (getRegisteredMethod(item, registeredName) !== method) return method;
  return (...args) => Reflect.apply(method, item, [actor, ...args]);
}

export function getLocalSignInteractionForRuntime(runtime, actor, item) {
  return getActorAwareMethod(runtime, actor, item, '尝试互动', 'interact');
}

export function getLocalSignShowForRuntime(runtime, actor, item) {
  return getActorAwareMethod(runtime, actor, item, '显示内容', 'show');
}

export function tryInteractSignForRuntime(runtime, item, actor) {
  assertLocalActor(runtime, actor);
  return interactWithSign(actor, item, getPorts(runtime));
}

export function showSignForRuntime(runtime, item, actor) {
  assertLocalActor(runtime, actor);
  return showSign(actor, item, getPorts(runtime));
}
