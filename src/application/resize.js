import { handleResize } from '../ui/input/resize.js';

const portsByRuntime = new WeakMap();
const pendingResize = new WeakSet();

function createPorts(runtime) {
  return {
    getResizeTimer() {
      return runtime.state.game.resizeTimer;
    },
    setResizeTimer(timer) {
      runtime.state.game.resizeTimer = timer;
    },
    clearTimeout(timer) {
      return runtime.platform.clearTimeout.call(void 0, timer);
    },
    schedule(callback, delay) {
      return runtime.platform.setTimeout.call(void 0, callback, delay);
    },
    getInitializeCanvas() {
      return runtime.rules.canvas.初始化canvas;
    },
    getUpdateIndicators() {
      return runtime.rules.indicators.更新物体指示器;
    },
    getDraw() {
      return runtime.rules.renderer.绘制;
    },
    invoke(rule) {
      return Reflect.apply(rule, undefined, []);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function handleResizeWithRuntime(runtime) {
  if (runtime.session?.protocol?.enabled && runtime.state.network?.联机模式 &&
      runtime.state.render.动画帧运行过 && runtime.platform.afterFrame) {
    runtime.platform.clearTimeout(runtime.state.game.resizeTimer);
    runtime.state.game.resizeTimer = null;
    pendingResize.add(runtime);
    return;
  }
  return handleResize(getPorts(runtime));
}

/** Resize once at the start of the next game frame, before rendering clears or samples the canvas. */
export function flushGameResize(runtime) {
  if (!pendingResize.delete(runtime)) return false;
  runtime.rules.canvas.初始化canvas();
  runtime.rules.minimap.绘制小地图();
  runtime.rules.indicators.更新物体指示器();
  return true;
}
