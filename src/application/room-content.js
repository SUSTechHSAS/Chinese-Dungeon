import { generateGold } from '../features/world/gold-generation.js';
import { placeStairs } from '../features/world/stair-placement.js';

const portsByRuntime = new WeakMap();

function liveSelectors(runtime, entries) {
  const selectors = {};
  for (const [name, select] of Object.entries(entries)) {
    Object.defineProperty(selectors, name, { enumerable: true, get: () => select(runtime) });
  }
  return selectors;
}

function createPorts(runtime) {
  return {
    legacyReceiver: runtime.compat.thisValue(undefined),
    world: liveSelectors(runtime, {
      currentFloor: (current) => current.state.world.当前层数,
      roomList: (current) => current.state.world.房间列表,
      lockedRooms: (current) => current.state.world.上锁房间列表,
    }),
    data: liveSelectors(runtime, {
      colors: (current) => current.data.颜色表,
      downstairs: (current) => current.data.单元格类型.楼梯下楼,
      maxStack: (current) => current.data.最大堆叠数,
    }),
    types: liveSelectors(runtime, {
      gold: (current) => current.types.金币,
    }),
    floors: liveSelectors(runtime, {
      switchFloor: (current) => current.rules.floors.切换楼层,
    }),
    placement: liveSelectors(runtime, {
      placeItemInRoom: (current) => current.rules.placement.放置物品到房间,
    }),
    random() {
      return Reflect.apply(runtime.state.game.prng, this.legacyReceiver, []);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function placeStairsWithRuntime(runtime, room, icon, type) {
  return placeStairs(getPorts(runtime), room, icon, type);
}

export function generateGoldWithRuntime(runtime) {
  return generateGold(getPorts(runtime));
}
