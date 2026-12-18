import { usePlantingSeed } from '../features/items/planting-seeds.js';
import { formatPlantingSeedTooltip } from '../ui/items/planting-seed-tooltip.js';
import { getLocalActor } from './actor-directory.js';
import { routesNativePlantingSeed, useActorPlantingSeed } from './world-actor-seeds.js';

export const id = 'application/item-planting-seeds';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Planting seed use requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Planting seed use requires this runtime local actor');
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  return {
    assertActor,
    getPlayerPosition(actor) {
      assertActor(actor);
      return actor.position;
    },
    getPlacementFinder() {
      return runtime.rules.generation.寻找可放置位置;
    },
    getPlantType(name) {
      return runtime.types[name];
    },
    getPlaceItem() {
      return runtime.rules.placement.放置物品到单元格;
    },
    notify(actor, ...args) {
      assertActor(actor);
      return runtime.rules.notifications.显示通知.call(void 0, ...args);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function usePlantingSeedForRuntime(runtime, item, actor, plant) {
  if (routesNativePlantingSeed(runtime, item)) return useActorPlantingSeed(runtime, actor, item).used;
  assertLocalActor(runtime, actor);
  return usePlantingSeed(actor, item, plant, getPorts(runtime));
}

export function getPlantingSeedTooltipForRuntime(runtime, item, plant, baseTooltip) {
  return formatPlantingSeedTooltip(item, plant, () => getPorts(runtime).getPlantType(plant), baseTooltip);
}
