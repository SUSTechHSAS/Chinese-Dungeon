import {
  bindInteractionButton,
  getInteractionButtonElement as getInteractionButtonView,
} from '../ui/input/interaction-button.js';
import { getLocalActor } from './actor-directory.js';
import {
  cancelNetworkPlayerInput,
  captureNetworkPlayerInput,
  isNativePlayerInputBlocked,
  onNetworkPlayerInputRetired,
  scheduleNetworkPlayerInput,
} from './network-player-lifecycle.js';

const portsByRuntime = new WeakMap();

/** Resolve the button element through the current runtime platform composition. */
export function getInteractionButtonElement(runtime) {
  return getInteractionButtonView(runtime.platform.document);
}

function requireLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Interaction button requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Interaction button only has the existing local-player capability');
  return actor;
}

function createPorts(runtime, actor) {
  const state = {};
  Object.defineProperties(state, {
    timer: {
      get: () => runtime.state.input.互动按钮长按定时器,
      set: (value) => {
        runtime.state.input.互动按钮长按定时器 = value;
      },
    },
    moved: {
      get: () => runtime.state.input.互动按钮触摸移动,
      set: (value) => {
        runtime.state.input.互动按钮触摸移动 = value;
      },
    },
    longPressed: {
      get: () => runtime.state.input.互动按钮长按已触发,
      set: (value) => {
        runtime.state.input.互动按钮长按已触发 = value;
      },
    },
  });

  return {
    actor,
    state,
    dom: runtime.dom,
    getButton: () => runtime.view.互动按钮,
    getGameState: () => runtime.state.game.游戏状态,
    isResting: () => actor.isResting,
    isGestureInputBlocked: () => isNativePlayerInputBlocked(runtime),
    captureGestureInput: () => captureNetworkPlayerInput(runtime),
    onInputRetired: (listener) => onNetworkPlayerInputRetired(runtime, listener),
    schedule(callback, delay) {
      return scheduleNetworkPlayerInput(runtime, 'timeout', callback, delay);
    },
    cancel(timer) {
      if (cancelNetworkPlayerInput(runtime, 'timeout', timer)) return;
      return runtime.platform.clearTimeout.call(void 0, timer);
    },
    startRest(currentActor) {
      requireLocalActor(runtime, currentActor);
      return runtime.rules.rest.开始休息.call(void 0);
    },
    stopRest(currentActor) {
      requireLocalActor(runtime, currentActor);
      return runtime.rules.rest.停止休息.call(void 0);
    },
  };
}

function getPorts(runtime, actor) {
  requireLocalActor(runtime, actor);
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime, actor));
  return portsByRuntime.get(runtime);
}

export function bindLocalInteractionButton(runtime, actor) {
  const stop = bindInteractionButton(getPorts(runtime, actor));
  if (typeof stop === 'function') runtime.onDispose?.(stop);
  return stop;
}

export function bindCurrentLocalInteractionButton(runtime) {
  return bindLocalInteractionButton(runtime, getLocalActor(runtime));
}
