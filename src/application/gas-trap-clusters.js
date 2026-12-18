import { generateGasTrapCluster, revealGasTrapCluster } from '../features/world/gas-trap-clusters.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    world: {
      getDungeonSize: () => runtime.state.world.地牢大小,
      getItemAt: (x, y) => runtime.state.world.地牢[y]?.[x]?.关联物品,
      clearItemAndType: (x, y) => {
        runtime.state.world.地牢[y][x].关联物品 = null;
        runtime.state.world.地牢[y][x].类型 = null;
      },
      addTimer: (timer) => runtime.state.world.所有计时器.push(timer),
      getDungeonGenerationMode: () => runtime.state.world.地牢生成方式,
      getBackgroundTypeAt: (y, x) => runtime.state.world.地牢[y][x].背景类型,
      getCurrentFloor: () => runtime.state.world.当前层数,
    },
    types: {
      isInvisibleGasTrap: (item) => item instanceof runtime.types.隐形毒气陷阱,
      getInvisibleGasTrapType: () => runtime.types.隐形毒气陷阱,
      getGasType: () => runtime.types.毒气,
      getRoomCellType: () => runtime.data.单元格类型.房间,
    },
    random: {
      getRandom: () => runtime.state.game.prng,
    },
    rules: {
      getNotification: () => runtime.rules.notifications.显示通知,
      getPlaceItem: () => runtime.rules.placement.放置物品到单元格,
      getRenderer: () => runtime.rules.renderer.绘制,
      getPositionAvailability: () => runtime.rules.placement.位置是否可用,
      getMovementFeasibility: () => runtime.rules.movement.检查移动可行性,
      getTimeRandomNumber: () => runtime.rules.random.生成时间随机数,
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function revealLocalGasTrapCluster(runtime, trapId, poisonDuration, poisonStrength) {
  revealGasTrapCluster(getPorts(runtime), trapId, poisonDuration, poisonStrength);
}

export function generateLocalGasTrapCluster(runtime, room) {
  generateGasTrapCluster(getPorts(runtime), room);
}
