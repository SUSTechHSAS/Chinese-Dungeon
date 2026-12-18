function invoke(callback, args) {
  return Reflect.apply(callback, undefined, args);
}

const reclaiming = new WeakSet();

function assertActor(actor, ports) {
  if (!actor || typeof ports.assertActor !== 'function')
    throw new TypeError('Obstacle workflow requires an explicit actor');
  ports.assertActor(actor);
}

export function togglePortableObstaclePlacement(actor, ports) {
  assertActor(actor, ports);
  if (actor.isPlacingObstacle) {
    actor.isPlacingObstacle = false;
    invoke(ports.effects.getNotify(), ['已取消放置障碍物。', '信息']);
    return false;
  }
  actor.isPlacingObstacle = true;
  invoke(ports.effects.getNotify(), ['请在地图上选择一个位置放置障碍物。', '信息', true]);
  return true;
}

export function reclaimPlacedObstacle(actor, obstacle, ports) {
  assertActor(actor, ports);
  if (actor.position.x !== obstacle.x || actor.position.y !== obstacle.y) return false;

  const cell = ports.world.getGrid()[obstacle.y]?.[obstacle.x];
  if (cell?.关联物品 !== obstacle || reclaiming.has(obstacle)) return false;
  reclaiming.add(obstacle);
  try {
    const collect = ports.inventory.getCollect(actor);
    const collectCall = collect.call;
    const portable = ports.types.createPortableObstacle({ 数量: 1, 强化: obstacle.强化 });
    if (!Reflect.apply(collectCall, collect, [undefined, portable, true, actor])) {
      invoke(ports.effects.getNotify(), ['背包已满，无法回收！', '错误']);
      return false;
    }

    if (ports.world.getGrid()[obstacle.y]?.[obstacle.x]?.关联物品 === obstacle) {
      ports.world.getGrid()[obstacle.y][obstacle.x].关联物品 = null;
      if (ports.world.getGrid()[obstacle.y][obstacle.x].类型 === ports.types.getItemCellType())
        ports.world.getGrid()[obstacle.y][obstacle.x].类型 = null;
    }
    invoke(ports.effects.getNotify(), ['成功回收了障碍物！', '成功']);
    invoke(ports.effects.getRender(), []);
    return true;
  } finally {
    reclaiming.delete(obstacle);
  }
}
