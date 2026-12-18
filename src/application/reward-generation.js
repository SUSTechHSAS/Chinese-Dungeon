import { generateRoomRewards } from '../features/world/reward-generation.js';

const portsByRuntime = new WeakMap();

function liveFields(runtime, entries) {
  const fields = {};
  for (const [name, select] of Object.entries(entries)) {
    Object.defineProperty(fields, name, { enumerable: true, get: () => select(runtime) });
  }
  return fields;
}

function createPorts(runtime) {
  return {
    legacyReceiver: runtime.compat.thisValue(undefined),
    world: liveFields(runtime, {
      currentFloor: (current) => current.state.world.当前层数,
      itemPool: (current) => current.state.world.物品池,
    }),
    game: liveFields(runtime, {
      mode: (current) => current.state.game.游戏状态,
      isCustomLevel: (current) => current.state.game.是否是自定义关卡,
      customSettings: (current) => current.state.game.自定义全局设置,
      prng: (current) => current.state.game.prng,
    }),
    cellTypes: liveFields(runtime, {
      item: (current) => current.data.单元格类型.物品,
    }),
    spawning: liveFields(runtime, {
      chooseWeighted: (current) => current.rules.spawning.加权随机选择,
    }),
    placement: liveFields(runtime, {
      placeItemInRoom: (current) => current.rules.placement.放置物品到房间,
    }),
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function generateRoomRewardsWithRuntime(runtime, room) {
  return generateRoomRewards(getPorts(runtime), room);
}
