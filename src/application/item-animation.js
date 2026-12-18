import {
  createItemMovementAnimation,
  captureItemMovementSource,
  playCapturedItemMovementAnimation,
} from '../ui/items/item-animation.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    terminalMode: () => runtime.state.game.命令行模式开启,
    optionalGlobal: (name) => runtime.platform.optionalGlobal(name),
    get document() {
      return runtime.platform.document;
    },
    get window() {
      return runtime.platform.window;
    },
    get DOMMatrixReadOnly() {
      return runtime.platform.DOMMatrixReadOnly;
    },
    get gsap() {
      return runtime.platform.globals.gsap;
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function createItemMovementAnimationWithRuntime(runtime, startElement, getTargetElement) {
  return createItemMovementAnimation(getPorts(runtime), startElement, getTargetElement);
}

export function captureItemMovementSourceWithRuntime(runtime, startElement) {
  return captureItemMovementSource(getPorts(runtime), startElement);
}

export function playCapturedItemMovementAnimationWithRuntime(runtime, source, getTargetElement, options) {
  return playCapturedItemMovementAnimation(getPorts(runtime), source, getTargetElement, options);
}
