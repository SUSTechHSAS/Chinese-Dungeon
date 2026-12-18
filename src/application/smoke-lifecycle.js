import { registerSmokeTimer, removeSmoke, updateSmoke } from '../features/world/smoke-lifecycle.js';
import { withConsumableWorldEffect } from './world-actor-consumable-effects.js';

export const id = 'application/smoke-lifecycle';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const world = {};
  Object.defineProperties(world, {
    dungeon: { get: () => runtime.state.world.地牢 },
    timers: {
      get: () => runtime.state.world.所有计时器,
      set: (value) => {
        runtime.state.world.所有计时器 = value;
      },
    },
  });
  const data = { cellType: {} };
  Object.defineProperty(data.cellType, 'item', {
    get: () => runtime.data.单元格类型.物品,
  });
  return { world, data };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function registerSmokeTimerForRuntime(runtime, item) {
  return registerSmokeTimer(item, getPorts(runtime));
}

export function updateSmokeForRuntime(runtime, item) {
  return withConsumableWorldEffect(runtime, item, () => updateSmoke(item, getPorts(runtime)));
}

export function removeSmokeForRuntime(runtime, item) {
  return withConsumableWorldEffect(runtime, item, () => removeSmoke(item, getPorts(runtime)));
}
