import { runtimeDateNow } from './runtime-clock.js';

import {
  handleCanvasTouchEnd,
  handleCanvasTouchMove,
  handleCanvasTouchStart,
  handleCanvasTouchCancel,
  handleCanvasWheelZoom,
  processSwipeMove,
} from '../ui/input/canvas-gestures.js';
import { getLocalActor } from './actor-directory.js';
import {
  cancelNetworkPlayerInput,
  captureNetworkPlayerInput,
  isNativePlayerInputBlocked,
  scheduleNetworkPlayerInput,
} from './network-player-lifecycle.js';

const portsByRuntime = new WeakMap();

function requireLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Canvas gestures require an explicit actor');
  if (actor !== getLocalActor(runtime)) {
    throw new TypeError('Canvas gestures only have the existing local-player capability');
  }
  return actor;
}

function createPorts(runtime, actor) {
  function assertActor(target) {
    if (target !== actor) throw new TypeError('Local canvas gesture capability received a foreign actor');
  }

  return {
    actor,
    get input() {
      return runtime.state.input;
    },
    get game() {
      return runtime.state.game;
    },
    get render() {
      return runtime.state.render;
    },
    get data() {
      return runtime.data;
    },
    get canvas() {
      return runtime.view.canvas;
    },
    get platform() {
      return runtime.platform;
    },
    now: () => runtimeDateNow(runtime),
    isGestureInputBlocked: () => isNativePlayerInputBlocked(runtime),
    captureGestureInput() {
      const input = runtime.state.input,
        game = runtime.state.game,
        current = captureNetworkPlayerInput(runtime);
      return () =>
        input === runtime.state.input &&
        game === runtime.state.game &&
        actor === getLocalActor(runtime) &&
        current();
    },
    on: (...args) => runtime.dom.on(...args),
    scheduleGestureInput: (kind, callback, delay) =>
      scheduleNetworkPlayerInput(runtime, kind, callback, delay),
    cancelGestureInput(kind, handle) {
      if (cancelNetworkPlayerInput(runtime, kind, handle)) return;
      const method = kind === 'interval' ? 'clearInterval' : 'clearTimeout';
      return runtime.platform[method].call(undefined, handle);
    },
    effects: {
      getWait(target) {
        assertActor(target);
        return runtime.rules.rest.玩家等待;
      },
      getClick(target) {
        assertActor(target);
        return runtime.rules.input.处理点击;
      },
      getProcessSwipeMove(target) {
        assertActor(target);
        return runtime.rules.input.processSwipeMove;
      },
      getMove(target) {
        assertActor(target);
        return runtime.rules.movement.移动玩家;
      },
      getMovementSteps(target) {
        assertActor(target);
        return runtime.rules.movement.获取实际移动步数;
      },
      getInitializeCanvas(target) {
        assertActor(target);
        return runtime.rules.canvas.初始化canvas;
      },
      getUpdateViewport(target) {
        assertActor(target);
        return runtime.rules.camera.更新视口;
      },
      getDraw(target) {
        assertActor(target);
        return runtime.rules.renderer.绘制;
      },
    },
  };
}

function getPorts(runtime, actor) {
  const localActor = requireLocalActor(runtime, actor);
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime, localActor));
  return portsByRuntime.get(runtime);
}

export function handleCanvasTouchStartWithRuntime(runtime, actor, event) {
  return handleCanvasTouchStart(getPorts(runtime, actor), event);
}

export function handleCanvasTouchMoveWithRuntime(runtime, actor, event) {
  return handleCanvasTouchMove(getPorts(runtime, actor), event);
}

export function handleCanvasTouchEndWithRuntime(runtime, actor, event) {
  return handleCanvasTouchEnd(getPorts(runtime, actor), event);
}

export function handleCanvasTouchCancelWithRuntime(runtime, actor, event) {
  return handleCanvasTouchCancel(getPorts(runtime, actor), event);
}

export function processSwipeMoveWithRuntime(runtime, actor) {
  return processSwipeMove(getPorts(runtime, actor));
}

export function handleCanvasWheelZoomWithRuntime(runtime, actor, event) {
  return handleCanvasWheelZoom(getPorts(runtime, actor), event);
}

export function handleCanvasTouchStartForRuntime(runtime, event) {
  return handleCanvasTouchStartWithRuntime(runtime, getLocalActor(runtime), event);
}

export function handleCanvasTouchMoveForRuntime(runtime, event) {
  return handleCanvasTouchMoveWithRuntime(runtime, getLocalActor(runtime), event);
}

export function handleCanvasTouchEndForRuntime(runtime, event) {
  return handleCanvasTouchEndWithRuntime(runtime, getLocalActor(runtime), event);
}

export function handleCanvasTouchCancelForRuntime(runtime, event) {
  return handleCanvasTouchCancelWithRuntime(runtime, getLocalActor(runtime), event);
}

export function processSwipeMoveForRuntime(runtime) {
  return processSwipeMoveWithRuntime(runtime, getLocalActor(runtime));
}

export function handleCanvasWheelZoomForRuntime(runtime, event) {
  return handleCanvasWheelZoomWithRuntime(runtime, getLocalActor(runtime), event);
}
