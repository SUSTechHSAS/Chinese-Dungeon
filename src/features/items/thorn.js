/** Actor-aware rules for thorn seeds and deployed thorn bushes. */

function requireActor(actor, ports) {
  if (actor == null || typeof ports?.assertActor !== 'function')
    throw new TypeError('Thorn operation requires an explicit actor');
  ports.assertActor(actor);
}

export function useThornSeed(actor, item, ports) {
  requireActor(actor, ports);
  if (item.堆叠数量 <= 0) return false;

  const directions = [
    { dx: 0, dy: 0 },
    { dx: 0, dy: -1 },
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
  ];
  let placed = false;
  let targetX = -1;
  let targetY = -1;

  for (const { dx, dy } of directions) {
    const x = actor.position.x + dx;
    const y = actor.position.y + dy;
    const inBounds = x >= 0 && x < ports.world.size && y >= 0 && y < ports.world.size;
    if (!inBounds) continue;
    const available = ports.placement.isAvailable(x, y, false);
    // The origin needs no path; a blocked neighboring line never authorizes planting.
    const reachable =
      available && dx === 0 && dy === 0
        ? true
        : ports.pathfinding.isLineAvailable(actor.position.x, actor.position.y, x, y, true);
    if (available && reachable) {
      targetX = x;
      targetY = y;
      placed = true;
      break;
    }
  }

  if (!placed) {
    ports.effects.notify(actor, '周围没有合适的地方播种！', '错误');
    return false;
  }

  const bush = ports.types.createBush({
    倒计时: item.自定义数据.get('荆棘持续时间'),
    爆炸时间: item.自定义数据.get('荆棘持续时间'),
    伤害: item.自定义数据.get('荆棘伤害'),
    减速概率: item.自定义数据.get('减速概率'),
    减速回合: item.自定义数据.get('减速回合'),
    强化: item.强化,
  });

  if (ports.placement.placeItem(bush, targetX, targetY)) {
    bush.x = targetX;
    bush.y = targetY;
    ports.world.timers.push(bush);
    ports.effects.notify(actor, `在 (${targetX}, ${targetY}) 种下了荆棘丛！`, '成功');
    item.堆叠数量 -= 1;
    ports.commitPayment?.(actor, item);
    ports.effects.planCellEffect(actor, [{ x: targetX, y: targetY }], '228B22');
    return true;
  }

  ports.effects.notify(actor, '无法放置荆棘丛！', '错误');
  return false;
}

export function reclaimThornBush(actor, bush, ports) {
  requireActor(actor, ports);
  if (actor.position.x !== bush.x || actor.position.y !== bush.y) return false;

  const seed = ports.types.createSeed({ 强化: bush.强化, 堆叠数量: 1 });
  if (ports.inventory.collect(actor, seed, true)) {
    ports.remove(bush);
    ports.effects.notify(actor, '成功回收了荆棘种子！', '成功');
    return true;
  }

  ports.effects.notify(actor, '背包已满，无法回收种子！', '错误');
  return false;
}

export function updateThornBush(bush, ports) {
  const remaining = bush.自定义数据.get('倒计时');
  if (remaining <= 0 && bush.发挥效果) ports.remove(bush);
  else bush.自定义数据.set('倒计时', remaining - 1);
}

export function removeThornBush(bush, ports) {
  if (bush.x !== null && bush.y !== null && ports.world.dungeon[bush.y]?.[bush.x]?.关联物品 === bush) {
    ports.world.dungeon[bush.y][bush.x].关联物品 = null;
    if (ports.world.dungeon[bush.y]?.[bush.x]?.类型 === ports.data.itemCellType)
      ports.world.dungeon[bush.y][bush.x].类型 = null;
    ports.world.dungeon[bush.y][bush.x].颜色索引 = ports.data.colorTableLength;
  }
  ports.world.timers = ports.world.timers.filter((item) => item !== bush);
}
