import { findGridPath } from '../../world/grid-search.js';

export function calculateMinotaurPath(monster, targetX, targetY, ports) {
  const path = [];
  const dx = targetX - monster.x;
  const dy = targetY - monster.y;

  if (dx === 0 && dy === 0) return path;

  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  const xStep = dx / steps;
  const yStep = dy / steps;
  let currentX = monster.x;
  let currentY = monster.y;

  for (let index = 0; index < steps; index++) {
    currentX += xStep;
    currentY += yStep;
    const nextX = Math.round(currentX);
    const nextY = Math.round(currentY);

    if (path.length > 0) {
      const previous = path[path.length - 1];
      if (previous.x === nextX && previous.y === nextY) continue;
    }
    path.push({ x: nextX, y: nextY });
  }

  // Keep the native straight charge and wall digging on an unobstructed approach. When a
  // creature or a solid item blocks the line, rejoin it beyond the blockage without jumping.
  if (!ports) return path;
  const blocked = path.slice(0, monster.移动距离).findIndex((point) => !monster.位置合法(point.x, point.y));
  if (blocked < 0) return path;
  const size = ports.world.dungeonSize;
  const grid = { size, canTraverse: (_x, _y, x, y) => monster.位置合法(x, y) };
  for (let end = Math.min(path.length - 1, 11); end > blocked; end--) {
    const point = path[end];
    if (!monster.位置合法(point.x, point.y)) continue;
    const detour = findGridPath(grid, monster.x, monster.y, point.x, point.y, 32);
    if (detour.length) return detour.slice(1).concat(path.slice(end + 1));
    break;
  }
  return path.slice(0, blocked);
}

export function calculateMinotaurTargetPath(monster, x, y) {
  return monster.计算路径(x, y);
}

export function planMinotaurPath(monster, ports) {
  let validPosition = null;

  for (let index = 0; index < Math.min(monster.目标路径.length, monster.移动距离); index++) {
    const node = monster.目标路径[index];
    const nextX = node.x;
    const nextY = node.y;
    const targetCell = ports.world.dungeon[nextY]?.[nextX];

    if (!targetCell || !monster.位置合法(nextX, nextY)) continue;
    if (targetCell.背景类型 === ports.data.cellTypes.墙壁) {
      targetCell.背景类型 = ports.data.cellTypes.走廊;
      ports.effects.getBuildWalls().call(void 0);
      validPosition = { x: nextX, y: nextY };
      break;
    }

    validPosition = { x: nextX, y: nextY };
  }
  if (validPosition) monster.目标路径 = [];
  return validPosition;
}

export function isMinotaurPositionLegal(monster, x, y, ignoreMonsters, ports) {
  if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) return false;
  const cell = ports.world.dungeon[y]?.[x];
  if (!cell) return false;
  if (cell.关联物品 && cell.关联物品.阻碍怪物) return false;
  if (!ignoreMonsters && cell.关联怪物 && cell.关联怪物 !== monster) return false;
  return true;
}
