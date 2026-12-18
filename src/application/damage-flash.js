import { getDamageFlashElement, triggerDamageFlash } from '../ui/effects/damage-flash.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    getEffect() {
      return getDamageFlashElement(runtime.platform.document);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function triggerDamageFlashWithRuntime(runtime) {
  return triggerDamageFlash(getPorts(runtime));
}
