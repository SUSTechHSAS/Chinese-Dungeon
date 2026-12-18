export function canGhostMoveTo(monster, fromX, fromY, toX, toY, ports) {
  if (toX < 0 || toX >= ports.world.dungeonSize || toY < 0 || toY >= ports.world.dungeonSize) return false;

  const targetCell = ports.world.dungeon[toY][toX];
  if (targetCell.背景类型 === ports.data.cellTypes.上锁的门) return false;
  if (targetCell.关联怪物 && targetCell.关联怪物 !== monster) return false;
  return true;
}

export function planGhostMovement(monster) {
  let currentPosition = { x: monster.x, y: monster.y };
  let validPosition = null;
  const feasibleDistance = monster.移动距离 + 1;

  for (let index = 0; index < Math.min(monster.目标路径.length, feasibleDistance); index++) {
    const node = monster.目标路径[index];
    const nextX = node.x;
    const nextY = node.y;

    if (monster.检查移动可行性(currentPosition.x, currentPosition.y, nextX, nextY)) {
      if (monster.位置合法(nextX, nextY)) validPosition = { x: nextX, y: nextY };
    } else {
      monster.目标路径 = monster.目标路径.slice(index);
      return currentPosition;
    }

    currentPosition = { x: nextX, y: nextY };

    if (validPosition && index >= Math.min(monster.移动距离, monster.目标路径.length) - 1) {
      monster.目标路径 = monster.目标路径.slice(index + 1);
      return validPosition;
    }
  }

  if (validPosition) monster.目标路径 = [];
  return validPosition;
}

export function isGhostPositionLegal(monster, x, y, ports) {
  const cell = ports.world.dungeon[y]?.[x];
  if (!cell) return false;
  if ([ports.data.cellTypes.上锁的门].includes(cell.背景类型)) return false;
  if ((cell.关联怪物 && cell.关联怪物 !== monster) || (cell.关联物品 && cell.关联物品.阻碍怪物)) return false;
  return true;
}

export function findGhostTargetPath(monster, targetX, targetY, ports) {
  monster.目标 = { x: targetX, y: targetY };
  const open = [];
  const closed = new Set();
  const directions = [
    { dx: 1, dy: 0 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: 0, dy: -1 },
  ];

  const start = { x: monster.x, y: monster.y, g: 0, parent: null };
  open.push(start);
  closed.add(`${start.x},${start.y}`);

  while (open.length > 0) {
    let current = open.shift();

    if (current.x === targetX && current.y === targetY) {
      const path = [];
      while (current.parent) {
        path.push(current);
        current = current.parent;
      }
      return path.reverse();
    }

    directions.forEach((direction) => {
      const nextX = current.x + direction.dx;
      const nextY = current.y + direction.dy;
      if (nextX < 0 || nextX >= ports.world.dungeonSize || nextY < 0 || nextY >= ports.world.dungeonSize)
        return;

      const targetCell = ports.world.dungeon[nextY][nextX];
      if (targetCell.背景类型 === ports.data.cellTypes.上锁的门) return;

      const key = `${nextX},${nextY}`;
      if (!closed.has(key)) {
        open.push({ x: nextX, y: nextY, g: current.g + 1, parent: current });
        closed.add(key);
      }
    });
  }
  return null;
}
