import { getCellTypeName, getExplosionColor } from '../features/rendering/dungeon-helpers.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    getCellType(name) {
      return runtime.data.单元格类型[name];
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function getExplosionColorWithRuntime(_runtime, distance) {
  return getExplosionColor(distance);
}

export function getCellTypeNameWithRuntime(runtime, type) {
  return getCellTypeName(type, getPorts(runtime));
}
