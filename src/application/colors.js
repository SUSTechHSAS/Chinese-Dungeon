import { blendColors, hexToRgb, hexToRgba } from '../features/rendering/colors.js';

const portsByRuntime = new WeakMap();

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) {
    portsByRuntime.set(runtime, {
      colors: {
        getHexToRgb: () => runtime.rules.colors.hexToRgb,
      },
    });
  }
  return portsByRuntime.get(runtime);
}

export function hexToRgbaWithRuntime(runtime, hex, alpha) {
  return hexToRgba(hex, alpha);
}

export function hexToRgbWithRuntime(runtime, hex) {
  return hexToRgb(hex);
}

export function blendColorsWithRuntime(runtime, hexArray) {
  return blendColors(hexArray, getPorts(runtime));
}
