import { bindMinimapTouch, createMinimapTouchDocumentPorts } from '../ui/input/minimap-touch.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    ...createMinimapTouchDocumentPorts(() => runtime.platform.document),
    on(target, type, listener, options) {
      return runtime.dom.on(target, type, listener, options);
    },
    getInnerWidth() {
      return runtime.platform.window.innerWidth;
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function bindMinimapTouchWithRuntime(runtime) {
  return bindMinimapTouch(getPorts(runtime));
}
