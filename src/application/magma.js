import { updateMagma } from '../features/items/magma.js';
import { routesNativeBucketLiquid, updateNativeBucketLiquid } from './world-actor-buckets.js';

export const id = 'application/magma';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const drafts = new WeakMap();
  const world = {};
  Object.defineProperties(world, {
    dungeon: { get: () => runtime.state.world.地牢 },
    size: { get: () => runtime.state.world.地牢大小 },
    timers: { get: () => runtime.state.world.所有计时器 },
  });
  world.destroyLinkedItem = (id) => {
    // This is the legacy world-timer compatibility path: it only destroys
    // an inventory entry when the placed instance still shares its ID.
    runtime.rules.inventory.处理销毁物品.call(void 0, id, true);
  };
  const data = { cellType: {}, environment: {} };
  Object.defineProperties(data.cellType, {
    wall: { get: () => runtime.data.单元格类型.墙壁 },
  });
  Object.defineProperties(data.environment, {
    magma: { get: () => runtime.data.环境类型.岩浆 },
    water: { get: () => runtime.data.环境类型.水 },
    ice: { get: () => runtime.data.环境类型.冰 },
    bloodIce: { get: () => runtime.data.环境类型.血冰 },
    bloodWater: { get: () => runtime.data.环境类型.血水 },
  });
  const types = {};
  Object.defineProperties(types, {
    obsidian: { get: () => runtime.types.黑曜石 },
  });
  types.createObsidian = (configuration) => {
    const world = runtime.state.world,
      timers = world.所有计时器;
    const item = new runtime.types.黑曜石(configuration);
    drafts.set(item, { world, timers });
    return item;
  };

  return {
    world,
    data,
    types,
    placement: {
      discardUnplaced(item, x, y) {
        const draft = drafts.get(item),
          world = runtime.state.world;
        if (
          !draft ||
          draft.world !== world ||
          draft.timers !== world.所有计时器 ||
          world.地牢[y]?.[x]?.关联物品 === item
        )
          return false;
        drafts.delete(item);
        for (let index = draft.timers.length - 1; index >= 0; index--)
          if (draft.timers[index] === item) draft.timers.splice(index, 1);
        return true;
      },
      placeItem: (item, x, y) => runtime.rules.placement.放置物品到单元格.call(void 0, item, x, y),
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function updateMagmaForRuntime(runtime, item) {
  if (
    runtime.state.network?.联机模式 &&
    (runtime.session?.ready === false || runtime.session?.protocol?.enabled)
  )
    return false;
  if (routesNativeBucketLiquid(runtime, item)) return updateNativeBucketLiquid(runtime, item);
  return updateMagma(item, getPorts(runtime));
}

export function getMagmaWorldPorts(runtime) {
  return getPorts(runtime);
}
