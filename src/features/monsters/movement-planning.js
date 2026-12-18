export function planMonsterMovement(monster, ports, movement) {
  if (!monster.目标路径?.length || monster.移动距离 <= 0) return null;
  let current = { x: monster.x, y: monster.y };
  let validPosition = null;
  const feasibleDistance = monster.移动距离 + 1;
  for (let index = 0; index < Math.min(monster.目标路径.length, feasibleDistance); index++) {
    const node = monster.目标路径[index];
    const nextX = node?.x;
    const nextY = node?.y;
    const cell = ports.world.dungeon[nextY]?.[nextX];
    if (!cell) return validPosition;
    if (
      (movement
        ? movement.canMove(current.x, current.y, nextX, nextY)
        : monster.检查移动可行性(current.x, current.y, nextX, nextY)) &&
      !(
        cell.关联物品 &&
        (cell.关联物品 instanceof ports.types.placedObstacle ||
          cell.关联物品 instanceof ports.types.obsidian ||
          (cell.关联物品.类型 === '开关砖' && cell.关联物品.阻碍怪物))
      )
    ) {
      if (movement ? movement.isValid(nextX, nextY) : monster.位置合法(nextX, nextY)) {
        validPosition = { x: nextX, y: nextY };
      }
    } else {
      monster.目标路径 = monster.目标路径.slice(index);
      // A traversed cell can be occupied even when the path beyond it was legal to probe.
      return validPosition;
    }
    current = { x: nextX, y: nextY };

    if (validPosition && index >= Math.min(monster.移动距离, monster.目标路径.length) - 1) {
      monster.目标路径 = monster.目标路径.slice(index);
      return validPosition;
    }
  }
  return validPosition;
}

export function checkMonsterMovementFeasibility(monster, fromX, fromY, toX, toY, ports) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  const xStep = dx / steps;
  const yStep = dy / steps;

  let currentX = fromX;
  let currentY = fromY;

  for (let index = 0; index <= steps; index++) {
    const x = Math.round(currentX);
    const y = Math.round(currentY);

    if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) return false;

    if (index > 0) {
      const previousX = Math.round(currentX - xStep);
      const previousY = Math.round(currentY - yStep);
      const direction = ports.effects.getMovementDirection().call(void 0, previousX, previousY, x, y);

      const currentCell = ports.world.dungeon[y][x];
      const previousCell = ports.world.dungeon[previousY][previousX];

      if (
        (currentCell.墙壁[direction.反方向墙] || previousCell.墙壁[direction.当前墙]) &&
        !monster.永久增益.some((buff) => buff.类型 === '矿工')
      ) {
        return false;
      }
    }

    if (x === toX && y === toY) break;

    currentX += xStep;
    currentY += yStep;
  }
  return true;
}

export function isMonsterPositionValid(monster, x, y, ports) {
  if (!ports.world.dungeon[y]?.[x]) return false;
  if (
    (ports.world.dungeon[y][x].类型 === ports.data.cellTypes.物品 &&
      ports.world.dungeon[y][x].关联物品?.阻碍怪物) ||
    ports.world.dungeon[y][x].关联物品 instanceof ports.types.smoke
  ) {
    return false;
  }
  if (
    ports.world.roomMap[y][x] !== -1 &&
    !ports.world.visitedRooms.has(ports.world.roomMap[y][x]) &&
    !monster.目标陷阱
  ) {
    return false;
  }
  if (ports.world.roomMap[y][x] === 0 && ports.world.gameStatus !== '图鉴') return false;
  const monsterRoom =
    ports.world.roomMap[monster.y]?.[monster.x] !== -1
      ? ports.world.rooms[ports.world.roomMap[monster.y][monster.x]]
      : null;
  if (monsterRoom && monsterRoom.类型 === '黑暗房间' && ports.world.roomMap[y]?.[x] !== monsterRoom.id) {
    return false;
  }
  if (ports.world.dungeon[y][x].关联怪物) return false;
  if (monster.永久增益.some((buff) => buff.类型 === '矿工')) {
    return (
      [
        ports.data.cellTypes.房间,
        ports.data.cellTypes.走廊,
        ports.data.cellTypes.门,
        ports.data.cellTypes.墙壁,
      ].includes(ports.world.dungeon[y][x].背景类型) &&
      ![ports.data.cellTypes.楼梯上楼, ports.data.cellTypes.楼梯下楼, ports.data.cellTypes.怪物].includes(
        ports.world.dungeon[y][x].类型,
      )
    );
  }
  return (
    [ports.data.cellTypes.房间, ports.data.cellTypes.走廊, ports.data.cellTypes.门].includes(
      ports.world.dungeon[y][x].背景类型,
    ) &&
    ![ports.data.cellTypes.楼梯上楼, ports.data.cellTypes.楼梯下楼, ports.data.cellTypes.怪物].includes(
      ports.world.dungeon[y][x].类型,
    )
  );
}
