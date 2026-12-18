import { collectActorInventoryItem } from './player-items.js';
import { reclaimThornBush, removeThornBush, updateThornBush, useThornSeed } from '../features/items/thorn.js';
import { getLocalActor } from './actor-directory.js';
import {
  routesNativePlantingSeed,
  useActorPlantingSeed,
  reclaimActorSeedPlant,
} from './world-actor-seeds.js';
import { getNativeSeedPlant } from './world-actor-seed-plants.js';

export const id = 'application/item-thorn';

const portsByRuntime = new WeakMap();
const localBushTargets = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Thorn operation requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Thorn operation requires this runtime local actor');
}

export function markLocalThornBushInteractionTarget(item, prototype) {
  if (Object.getPrototypeOf(item) === prototype) localBushTargets.set(item, prototype.尝试互动);
}

export function isLocalThornBushInteractionTarget(item) {
  return item != null && localBushTargets.has(item);
}

function createPorts(runtime) {
  const actor = getLocalActor(runtime);
  const world = {};
  Object.defineProperties(world, {
    dungeon: { get: () => runtime.state.world.地牢 },
    size: { get: () => runtime.state.world.地牢大小 },
    timers: {
      get: () => runtime.state.world.所有计时器,
      set: (value) => {
        runtime.state.world.所有计时器 = value;
      },
    },
  });

  const ports = {
    assertActor: (selected) => assertLocalActor(runtime, selected),
    world,
    data: {
      get itemCellType() {
        return runtime.data.单元格类型.物品;
      },
      get colorTableLength() {
        return runtime.data.颜色表.length;
      },
    },
    placement: {
      isAvailable: (x, y, ignoreMonsters) =>
        runtime.rules.placement.位置是否可用.call(void 0, x, y, ignoreMonsters),
      placeItem: (item, x, y) => runtime.rules.placement.放置物品到单元格.call(void 0, item, x, y),
    },
    pathfinding: {
      isLineAvailable: (x1, y1, x2, y2, includeTarget) =>
        runtime.rules.movement.检查直线移动可行性.call(void 0, x1, y1, x2, y2, includeTarget),
    },
    types: {
      createBush: (configuration) => new runtime.types.荆棘丛(configuration),
      createSeed: (configuration) => new runtime.types.荆棘种子(configuration),
    },
    inventory: {
      collect: (selected, item, direct) => {
        assertLocalActor(runtime, selected);
        return collectActorInventoryItem(runtime, selected, item, direct);
      },
    },
    effects: {
      notify: (selected, ...args) => {
        assertLocalActor(runtime, selected);
        return runtime.rules.notifications.显示通知.call(void 0, ...args);
      },
      planCellEffect: (selected, ...args) => {
        assertLocalActor(runtime, selected);
        return runtime.rules.effects.计划显示格子特效.call(void 0, ...args);
      },
    },
  };
  ports.remove = (item) => removeThornBush(item, ports);
  return { actor, ports };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime).ports);
  return portsByRuntime.get(runtime);
}

export function useThornSeedForRuntime(runtime, item, actor) {
  if (routesNativePlantingSeed(runtime, item)) return useActorPlantingSeed(runtime, actor, item).used;
  assertLocalActor(runtime, actor);
  return useThornSeed(actor, item, getPorts(runtime));
}

export function getLocalThornBushInteractionForRuntime(runtime, actor, item) {
  assertLocalActor(runtime, actor);
  const method = item?.尝试互动;
  if (localBushTargets.get(item) !== method) return method;
  return (...args) => Reflect.apply(method, item, [actor, ...args]);
}

export function tryInteractThornBushForRuntime(runtime, item, actor) {
  if (getNativeSeedPlant(runtime, item)) return reclaimActorSeedPlant(runtime, actor, item).used;
  assertLocalActor(runtime, actor);
  return reclaimThornBush(actor, item, getPorts(runtime));
}

export function updateThornBushForRuntime(runtime, item) {
  const record = getNativeSeedPlant(runtime, item);
  if (record) return record.update();
  return updateThornBush(item, getPorts(runtime));
}

export function removeThornBushForRuntime(runtime, item) {
  const record = getNativeSeedPlant(runtime, item);
  if (record) return record.finish();
  return removeThornBush(item, getPorts(runtime));
}
