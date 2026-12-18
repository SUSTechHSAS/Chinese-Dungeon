import {
  bindCanvasClick,
  bindCanvasTouchEnd,
  bindCanvasTouchMove,
  bindCanvasTouchStart,
  bindCanvasWheel,
  dispatchCanvasMapClick,
  dispatchCanvasTouchClick,
} from '../ui/input/canvas-events.js';
import { handleCanvasTouchCancelForRuntime } from './canvas-gestures.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    get canvas() {
      return runtime.view.canvas;
    },
    getTouchStart() {
      return runtime.rules.input.handleCanvasTouchStart;
    },
    getTouchMove() {
      return runtime.rules.input.handleCanvasTouchMove;
    },
    getTouchEnd() {
      return runtime.rules.input.handleCanvasTouchEnd;
    },
    getMapClick() {
      return runtime.rules.input.处理地图单击;
    },
    getWheelZoom() {
      return runtime.rules.input.handleCanvasWheelZoom;
    },
    on(target, type, listener, options) {
      return runtime.dom.on(target, type, listener, options);
    },
    invoke(rule, args) {
      return Reflect.apply(rule, undefined, args);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function dispatchCanvasMapClickWithRuntime(runtime, event) {
  const clickRule = runtime.rules.input.处理点击;
  dispatchCanvasMapClick(event, (clientX, clientY) => {
    Reflect.apply(clickRule, undefined, [clientX, clientY]);
  });
}

export function dispatchCanvasTouchClickWithRuntime(runtime, event) {
  dispatchCanvasTouchClick(event, () => runtime.rules.input.处理点击);
}

export function bindCanvasTouchStartWithRuntime(runtime) {
  return bindCanvasTouchStart(getPorts(runtime));
}

export function bindCanvasTouchMoveWithRuntime(runtime) {
  return bindCanvasTouchMove(getPorts(runtime));
}

export function bindCanvasTouchEndWithRuntime(runtime) {
  return bindCanvasTouchEnd(getPorts(runtime));
}

export function bindCanvasTouchCancelWithRuntime(runtime) {
  // Cancellation is cleanup only; it must not reuse the ending/click rule.
  return runtime.dom.on(runtime.view.canvas, 'touchcancel', (event) =>
    handleCanvasTouchCancelForRuntime(runtime, event),
  );
}

export function bindCanvasClickWithRuntime(runtime) {
  return bindCanvasClick(getPorts(runtime));
}

export function bindCanvasWheelWithRuntime(runtime) {
  return bindCanvasWheel(getPorts(runtime));
}
