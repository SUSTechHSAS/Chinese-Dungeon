import {
  closeAcquisitionWindow,
  closeMerchantWindow,
  getAcquisitionWindowElement,
  getMerchantWindowElement,
} from '../ui/trading/window.js';
import { getLocalActor } from './actor-directory.js';
import { restoreGameSurfaceFocus } from '../ui/input/game-focus.js';

const portsByRuntime = new WeakMap();

function requireLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Trading window close requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Trading window close only has the existing local-player capability');
  return actor;
}

function createPorts(runtime, actor) {
  const assertActor = (target) => {
    if (target !== actor) throw new TypeError('Trading window capability received a foreign actor');
  };
  return {
    getAcquisitionWindow(target) {
      assertActor(target);
      return getAcquisitionWindowElement(runtime.platform.document);
    },
    getMerchantWindow(target) {
      assertActor(target);
      return getMerchantWindowElement(runtime.platform.document);
    },
    schedule(target, callback, delay) {
      assertActor(target);
      return runtime.platform.setTimeout.call(void 0, callback, delay);
    },
    adjustMovement(target, amount) {
      assertActor(target);
      target.attributes.允许移动 += amount;
    },
    setInteraction(target, value) {
      assertActor(target);
      runtime.state.game.NPC互动中 = value;
    },
    setCurrentNpc(target, value) {
      assertActor(target);
      runtime.state.game.当前NPC = value;
    },
    restoreGameFocus(target, window) {
      assertActor(target);
      return restoreGameSurfaceFocus(runtime.platform.document, window);
    },
  };
}

function getPorts(runtime, actor) {
  const localActor = requireLocalActor(runtime, actor);
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime, localActor));
  return { actor: localActor, ports: portsByRuntime.get(runtime) };
}

export function closeAcquisitionWindowWithRuntime(runtime, actor) {
  const { actor: localActor, ports } = getPorts(runtime, actor);
  return closeAcquisitionWindow(localActor, ports);
}

export function closeMerchantWindowWithRuntime(runtime, actor) {
  const { actor: localActor, ports } = getPorts(runtime, actor);
  return closeMerchantWindow(localActor, ports);
}

export function closeCurrentLocalAcquisitionWindow(runtime) {
  return closeAcquisitionWindowWithRuntime(runtime, getLocalActor(runtime));
}

export function closeCurrentLocalMerchantWindow(runtime) {
  return closeMerchantWindowWithRuntime(runtime, getLocalActor(runtime));
}
