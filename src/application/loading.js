import {
  getLoadingInfoElement,
  getLoadingOverlayElement,
  hideLoading,
  showLoading,
} from '../ui/loading-panel.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    getOverlay() {
      return getLoadingOverlayElement(runtime.platform.document);
    },
    getInfo() {
      return getLoadingInfoElement(runtime.platform.document);
    },
    requestFrame(callback) {
      return runtime.platform.requestAnimationFrame.call(void 0, callback);
    },
    schedule(callback, delay) {
      return runtime.platform.setTimeout.call(void 0, callback, delay);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function showLoadingWithRuntime(runtime, message) {
  return showLoading(getPorts(runtime), message);
}

export function hideLoadingWithRuntime(runtime) {
  return hideLoading(getPorts(runtime));
}
