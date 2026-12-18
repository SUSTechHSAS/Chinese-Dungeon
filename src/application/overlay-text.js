import {
  getOverlayTextContentElement,
  getOverlayTextMaskElement,
  showOverlayText,
} from '../ui/effects/overlay-text.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    getOverlay() {
      return getOverlayTextMaskElement(runtime.platform.document);
    },
    getContent() {
      return getOverlayTextContentElement(runtime.platform.document);
    },
    hasGsap() {
      return typeof runtime.platform.optionalGlobal('gsap') !== 'undefined';
    },
    getGsap() {
      return runtime.platform.globals.gsap;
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

export function showOverlayTextWithRuntime(runtime, content, duration, fontSize, color) {
  return showOverlayText(getPorts(runtime), content, duration, fontSize, color);
}
