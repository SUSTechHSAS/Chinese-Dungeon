export function useBomb(actor, bomb, playerUse, x, y, ports, useBaseItem) {
  if (playerUse) ports.effects.assertActor(actor);
  if (playerUse && ports.effects.useInventoryBomb) {
    const result = ports.effects.useInventoryBomb(actor, bomb);
    if (result !== undefined) return result;
  }
  if (ports.world.weather.includes('严寒')) {
    if (!playerUse) bomb.能否拾起 = true;
    ports.effects.notify('温度过低，炸弹打不着火了！', '警告');
    return 0;
  }

  if (playerUse) {
    const previousCountdown = bomb.自定义数据.get('倒计时');
    bomb.自定义数据.set('倒计时', bomb.自定义数据.get('爆炸时间'));
    let placed;
    try {
      placed = ports.effects.placeNearActor(actor, bomb, false);
    } catch (error) {
      bomb.自定义数据.set('倒计时', previousCountdown);
      throw error;
    }
    const { x: placedX, y: placedY, 新物品 } = placed ?? {};
    if (
      placedX == null ||
      placedY == null ||
      !新物品 ||
      (ports.effects.isPlacementCurrent && !ports.effects.isPlacementCurrent(新物品, placedX, placedY))
    ) {
      bomb.自定义数据.set('倒计时', previousCountdown);
      return false;
    }
    useBaseItem();
    // A player can pick up a disarmed enemy bomb and light it again.
    新物品.自定义数据?.set('来源', '玩家');
    新物品.x = placedX;
    新物品.y = placedY;
    ports.world.timers.push(新物品);
    return true;
  }

  useBaseItem();
  bomb.x = x;
  bomb.y = y;
  ports.world.timers.push(bomb);
  return true;
}

export function updateBombCountdown(bomb, ports) {
  const remainingTurns = bomb.自定义数据.get('倒计时');
  if (remainingTurns <= 0) {
    bomb.触发爆炸();
    ports.world.timers = ports.world.timers.filter((item) => item !== bomb);
  }
  bomb.自定义数据.set('倒计时', remainingTurns - 1);
}

const detonated = new WeakSet();

/** A chain may reach the same live object before its cell has been cleared. */
export function runBombDetonation(bomb, explode) {
  if (bomb.能否拾起 || detonated.has(bomb)) return;
  detonated.add(bomb);
  return explode();
}

export function triggerBomb(bomb) {
  return runBombDetonation(bomb, () => {
    const blastCells = bomb.计算爆炸范围();
    bomb.显示爆炸效果(blastCells);
    bomb.处理爆炸效果(blastCells);
  });
}

export function bombBlastRadius(bomb) {
  return bomb.强化 ? bomb.自定义数据.get('爆炸范围') * 2 : bomb.自定义数据.get('爆炸范围');
}

export function calculateBombBlastRange(bomb, ports) {
  // Boss meteors can scatter beyond the map. They have no on-map blast origin.
  if (
    !Number.isSafeInteger(bomb.x) ||
    !Number.isSafeInteger(bomb.y) ||
    bomb.x < 0 ||
    bomb.y < 0 ||
    bomb.x >= ports.world.dungeonSize ||
    bomb.y >= ports.world.dungeonSize ||
    !ports.world.dungeon[bomb.y]?.[bomb.x]
  )
    return [];
  const reachable = [];
  const queue = [{ x: bomb.x, y: bomb.y, 距离: 0 }];
  const visited = new Set([`${bomb.x},${bomb.y}`]);

  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    reachable.push(current);
    if (current.距离 >= bomb.爆炸范围) continue;

    const directions = [
      { dx: 1, dy: 0 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: 0, dy: -1 },
    ];
    directions.forEach(({ dx, dy }) => {
      const x = current.x + dx;
      const y = current.y + dy;
      const key = `${x},${y}`;
      if (
        x >= 0 &&
        x < ports.world.dungeonSize &&
        y >= 0 &&
        y < ports.world.dungeonSize &&
        !visited.has(key) &&
        bomb.检查路径可行性(current.x, current.y, x, y)
      ) {
        visited.add(key);
        queue.push({ x, y, 距离: current.距离 + 1 });
      }
    });
  }
  return reachable;
}

export function checkBombBlastPath(fromX, fromY, toX, toY, ports) {
  const direction = ports.effects.getMovementDirection(fromX, fromY, toX, toY);
  const currentCell = ports.world.dungeon[fromY][fromX];
  const targetCell = ports.world.dungeon[toY][toX];
  if (currentCell.墙壁[direction.当前墙] || targetCell.墙壁[direction.反方向墙]) return false;

  return [
    ports.data.cellTypes.room,
    ports.data.cellTypes.corridor,
    ports.data.cellTypes.door,
    ports.data.cellTypes.lockedDoor,
  ].includes(targetCell.背景类型);
}

export function showBombBlast(bomb, blastCells, ports) {
  ports.view.enqueueExplosion(blastCells, bomb.爆炸范围);
}

export function removeBomb(bomb, ports) {
  if (bomb.x !== null && bomb.y !== null && ports.world.dungeon[bomb.y]?.[bomb.x]?.关联物品 === bomb) {
    ports.world.dungeon[bomb.y][bomb.x].关联物品 = null;
    if (ports.world.dungeon[bomb.y][bomb.x].类型 === ports.data.cellTypes.item)
      ports.world.dungeon[bomb.y][bomb.x].类型 = null;
  }
  ports.world.timers = ports.world.timers.filter((item) => item !== bomb);
  ports.effects.render();
}
