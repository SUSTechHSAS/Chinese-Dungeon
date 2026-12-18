import { createWorldMapElementPorts, getWorldMapElement } from '../ui/world-map/elements.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return createWorldMapElementPorts(() => runtime.platform.document);
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function getWorldMapElementWithRuntime(runtime, id) {
  return getWorldMapElement(id, getPorts(runtime));
}
