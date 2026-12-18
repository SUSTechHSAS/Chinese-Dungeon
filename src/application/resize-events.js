import { bindResizeListener, invokeInitialResize } from '../ui/input/resize-events.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    getWindow: () => runtime.platform.window,
    getResizeHandler: () => runtime.rules.input.handleResize,
    getWindowResizeListenerRegistrar: () => {
      const dom = runtime.dom;
      const on = dom.on;
      return (target, type, listener) => Reflect.apply(on, dom, [target, type, listener]);
    },
    invokeInitialResize: () => runtime.rules.input.handleResize.call(void 0),
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function bindResizeListenerWithRuntime(runtime) {
  return bindResizeListener(getPorts(runtime));
}

export function invokeInitialResizeWithRuntime(runtime) {
  return invokeInitialResize(getPorts(runtime));
}
