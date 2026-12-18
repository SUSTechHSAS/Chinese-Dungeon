import { getFontPresets } from '../features/rendering/canvas-primitives.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    get fontState() {
      return runtime.data.字体预设;
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function getFontPresetsWithRuntime(runtime, cellSize) {
  return getFontPresets(cellSize, getPorts(runtime).fontState);
}
