import { assertItemOwner } from '../features/items/ownership.js';
import { collectActorInventoryItem, destroyActorInventoryItem } from './player-items.js';
import {
  updatePotionLiquid,
  useBloodWaterBucket,
  useEmptyBucket,
  useIceBucket,
  useMoltenBucket,
  usePotionBucket,
  useWaterBucket,
} from '../features/items/bucket-liquids.js';
import { getLocalActor } from './actor-directory.js';
import {
  routesNativeBucketUse,
  useActorBucket,
  routesNativeBucketLiquid,
  updateNativeBucketLiquid,
} from './world-actor-buckets.js';

export const id = 'application/bucket-liquids';

const worldPortsByRuntime = new WeakMap();
const actorCapabilitiesByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (!actor) throw new TypeError('Bucket operation requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Bucket operation requires this runtime local actor');
}

function createWorldPorts(runtime) {
  const world = {};
  for (const [name, key] of [
    ['dungeon', '地牢'],
    ['size', '地牢大小'],
    ['weather', '当前天气效果'],
  ]) {
    Object.defineProperty(world, name, { get: () => runtime.state.world[key] });
  }
  Object.defineProperty(world, 'timers', {
    get: () => runtime.state.world.所有计时器,
    set: (value) => {
      runtime.state.world.所有计时器 = value;
    },
  });
  let timerSnapshot = null;
  world.snapshotTimers = () => {
    timerSnapshot = [...(runtime.state.world.所有计时器 ?? [])];
    return timerSnapshot;
  };
  world.restoreTimers = (snapshot = timerSnapshot) => {
    if (snapshot) runtime.state.world.所有计时器 = [...snapshot];
  };
  world.removeItemAt = (x, y, item) => {
    const cell = runtime.state.world.地牢[y]?.[x];
    if (cell?.关联物品 === item) {
      cell.关联物品 = null;
      if (cell.类型 === runtime.data.单元格类型.物品) cell.类型 = null;
    }
    runtime.state.world.所有计时器 = (runtime.state.world.所有计时器 ?? []).filter((timer) => timer !== item);
  };

  const data = { cellType: {}, environment: {} };
  Object.defineProperties(data.cellType, {
    wall: { get: () => runtime.data.单元格类型.墙壁 },
    room: { get: () => runtime.data.单元格类型.房间 },
    corridor: { get: () => runtime.data.单元格类型.走廊 },
    door: { get: () => runtime.data.单元格类型.门 },
    lockedDoor: { get: () => runtime.data.单元格类型.上锁的门 },
    item: { get: () => runtime.data.单元格类型.物品 },
  });
  Object.defineProperties(data.environment, {
    magma: { get: () => runtime.data.环境类型.岩浆 },
    water: { get: () => runtime.data.环境类型.水 },
    potionWater: { get: () => runtime.data.环境类型.药水水域 },
    ice: { get: () => runtime.data.环境类型.冰 },
    bloodIce: { get: () => runtime.data.环境类型.血冰 },
    bloodWater: { get: () => runtime.data.环境类型.血水 },
    grass: { get: () => runtime.data.环境类型.草地 },
  });

  const types = {};
  for (const [name, key] of [
    ['magmaBucket', '岩浆桶'],
    ['waterBucket', '水桶'],
    ['emptyBucket', '空桶'],
    ['iceBucket', '冰桶'],
    ['bloodWaterBucket', '血水桶'],
    ['potionLiquid', '药水液'],
    ['magma', '岩浆'],
    ['fireItem', '火焰物品'],
    ['obsidian', '黑曜石'],
  ]) {
    Object.defineProperty(types, name, { get: () => runtime.types[key] });
  }

  return {
    world,
    data,
    types,
    pathfinding: {
      reachable: (x, y, range) =>
        Reflect.apply(runtime.rules.pathfinding.获取可达格子, void 0, [x, y, range]),
    },
    placement: {
      placeItem: (item, x, y) =>
        Reflect.apply(runtime.rules.placement.放置物品到单元格, void 0, [item, x, y]),
    },
    notifications: {
      display: (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
      addLog: (...args) => runtime.rules.notifications.添加日志.call(void 0, ...args),
    },
    effects: {
      draw: () => runtime.rules.renderer.绘制.call(void 0),
    },
  };
}

function createActorCapabilities(runtime) {
  return {
    assertActor: (actor) => assertLocalActor(runtime, actor),
    inventory: {
      replace: (actor, item, replacement) => replaceInventory(runtime, actor, item, replacement),
      destroy: (actor, id, direct) => destroyActorInventoryItem(runtime, actor, id, direct),
      refresh: () => runtime.rules.inventory.更新背包显示.call(void 0),
    },
    equipment: {
      refresh: () => runtime.rules.equipment.更新装备显示.call(void 0),
    },
  };
}

function getWorldPorts(runtime) {
  if (!worldPortsByRuntime.has(runtime)) worldPortsByRuntime.set(runtime, createWorldPorts(runtime));
  return worldPortsByRuntime.get(runtime);
}

function getActorCapabilities(runtime) {
  if (!actorCapabilitiesByRuntime.has(runtime))
    actorCapabilitiesByRuntime.set(runtime, createActorCapabilities(runtime));
  return actorCapabilitiesByRuntime.get(runtime);
}

function restoreInventory(actor, item, snapshot) {
  item.唯一标识 = snapshot.id;
  item.堆叠数量 = snapshot.stack;
  item.已装备 = snapshot.equipped;
  item.装备槽位 = snapshot.slot;
  item.isActive = snapshot.active;
  item.自定义数据 = new Map(snapshot.data);
  actor.inventory.clear();
  for (const [id, entry] of snapshot.inventoryEntries) actor.inventory.set(id, entry);
  actor.equipment.clear();
  for (const [slot, equipped] of snapshot.equipmentEntries) actor.equipment.set(slot, equipped);
}

function refreshInventoryAndEquipment(runtime) {
  try {
    runtime.rules.inventory.更新背包显示.call(void 0);
  } catch {}
  try {
    runtime.rules.equipment.更新装备显示.call(void 0);
  } catch {}
}

function replaceInventory(runtime, actor, item, replacement) {
  assertLocalActor(runtime, actor);
  const oldEntry = actor.inventory.get(item.唯一标识);
  if (oldEntry !== item) return false;
  const oldStack = item.堆叠数量;
  const snapshot = {
    id: item.唯一标识,
    stack: oldStack,
    equipped: Boolean(item.已装备),
    slot: item.装备槽位,
    active: item.isActive,
    data: [...item.自定义数据.entries()],
    inventoryEntries: [...actor.inventory.entries()],
    equipmentEntries: [...actor.equipment.entries()],
  };

  const rollback = () => {
    restoreInventory(actor, item, snapshot);
    refreshInventoryAndEquipment(runtime);
    return false;
  };
  try {
    if (oldStack > 1) item.堆叠数量 = oldStack - 1;
    else {
      const destroyed = destroyActorInventoryItem(runtime, actor, item.唯一标识, true);
      if (!destroyed || actor.inventory.get(snapshot.id) === item) return rollback();
    }

    const collected = collectActorInventoryItem(runtime, actor, replacement, true);
    if (!collected || actor.inventory.get(replacement.唯一标识) !== replacement) return rollback();

    if (snapshot.equipped && snapshot.slot !== null && snapshot.slot !== undefined) {
      if (replacement.已装备 && replacement.取消装备) replacement.取消装备();
      item.已装备 = false;
      replacement.已装备 = true;
      replacement.装备槽位 = snapshot.slot;
      actor.equipment.set(snapshot.slot, replacement);
    }
    return true;
  } catch {
    return rollback();
  }
}

function getLocalBucketLiquidPorts(runtime, actor, item) {
  assertLocalActor(runtime, actor);
  assertItemOwner(actor, item);
  return { ...getWorldPorts(runtime), ...getActorCapabilities(runtime) };
}

export function useMoltenBucketForRuntime(runtime, item, actor) {
  if (routesNativeBucketUse(runtime, item)) return useActorBucket(runtime, actor, item).used === true;
  return useMoltenBucket(item, actor, getLocalBucketLiquidPorts(runtime, actor, item));
}

export function useWaterBucketForRuntime(runtime, item, actor) {
  if (routesNativeBucketUse(runtime, item)) return useActorBucket(runtime, actor, item).used === true;
  return useWaterBucket(item, actor, getLocalBucketLiquidPorts(runtime, actor, item));
}

export function useEmptyBucketForRuntime(runtime, item, actor) {
  if (routesNativeBucketUse(runtime, item)) return useActorBucket(runtime, actor, item).used === true;
  return useEmptyBucket(item, actor, getLocalBucketLiquidPorts(runtime, actor, item));
}

export function useIceBucketForRuntime(runtime, item, actor) {
  if (routesNativeBucketUse(runtime, item)) return useActorBucket(runtime, actor, item).used === true;
  return useIceBucket(item, actor, getLocalBucketLiquidPorts(runtime, actor, item));
}

export function useBloodWaterBucketForRuntime(runtime, item, actor) {
  if (routesNativeBucketUse(runtime, item)) return useActorBucket(runtime, actor, item).used === true;
  return useBloodWaterBucket(item, actor, getLocalBucketLiquidPorts(runtime, actor, item));
}

export function usePotionBucketForRuntime(runtime, item, actor) {
  if (routesNativeBucketUse(runtime, item)) return useActorBucket(runtime, actor, item).used === true;
  return usePotionBucket(item, actor, getLocalBucketLiquidPorts(runtime, actor, item));
}

export function updatePotionLiquidForRuntime(runtime, item) {
  if (
    runtime.state.network?.联机模式 &&
    (runtime.session?.ready === false || runtime.session?.protocol?.enabled)
  )
    return false;
  if (routesNativeBucketLiquid(runtime, item)) return updateNativeBucketLiquid(runtime, item);
  return updatePotionLiquid(item, getWorldPorts(runtime));
}
