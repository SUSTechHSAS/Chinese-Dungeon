export function findPairedPortal(ports, sourcePortal) {
  if (!sourcePortal) return null;
  for (const portal of ports.world.portals) {
    if (
      (portal.y !== sourcePortal.y || portal.x !== sourcePortal.x) &&
      portal.自定义数据.get('传送门ID') === sourcePortal.自定义数据.get('传送门ID')
    ) {
      return portal;
    }
  }
  return null;
}

export function findPortalExit(ports, portal) {
  const directions = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];
  for (const [dx, dy] of directions) {
    const x = portal.x + dx;
    const y = portal.y + dy;
    if (ports.placement.isAvailable.call(void 0, x, y, false)) return { x, y };
  }
  return null;
}

export function directionToVector(direction) {
  if (direction === 'N') return { dx: 0, dy: -1 };
  if (direction === 'S') return { dx: 0, dy: 1 };
  if (direction === 'E') return { dx: 1, dy: 0 };
  if (direction === 'W') return { dx: -1, dy: 0 };
  return null;
}

export function vectorToAngle(dx, dy) {
  return ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
}

export function rotateDirection(originalDirection, rotationAngle) {
  const directions = ['N', 'E', 'S', 'W'];
  const angle = ((rotationAngle % 360) + 360) % 360;
  const index = directions.indexOf(originalDirection);
  if (index === -1) return originalDirection;
  if (angle === 0) return originalDirection;
  const steps = angle / 90;
  const nextIndex = (index + steps) % 4;
  return directions[nextIndex];
}

export function rotateVector({ dx, dy }, rotationAngle) {
  const radians = (rotationAngle * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const nextDx = Math.round(dx * cos - dy * sin);
  const nextDy = Math.round(dx * sin + dy * cos);
  return { dx: nextDx, dy: nextDy };
}

export function findPortalExitVector(ports, portal) {
  const { x, y } = portal;
  const directions = [
    { dir: 'N', dx: 0, dy: -1 },
    { dir: 'S', dx: 0, dy: 1 },
    { dir: 'E', dx: 1, dy: 0 },
    { dir: 'W', dx: -1, dy: 0 },
  ];
  for (const { dx, dy } of directions) {
    const neighborX = x + dx;
    const neighborY = y + dy;
    const neighborCell = ports.world.dungeon[neighborY]?.[neighborX];
    if (
      neighborCell &&
      [ports.cellTypes.room, ports.cellTypes.corridor].includes(neighborCell.背景类型) &&
      !neighborCell?.阻碍视野
    ) {
      return { dx, dy };
    }
  }
  return null;
}

export function rotateWallAttributes(wall, rotationAngle) {
  const nextWall = { 上: false, 右: false, 下: false, 左: false };
  const angle = ((rotationAngle % 360) + 360) % 360;

  if (angle === 0) return { ...wall };
  if (angle === 90) {
    if (wall.上) nextWall.右 = true;
    if (wall.右) nextWall.下 = true;
    if (wall.下) nextWall.左 = true;
    if (wall.左) nextWall.上 = true;
  } else if (angle === 180) {
    if (wall.上) nextWall.下 = true;
    if (wall.下) nextWall.上 = true;
    if (wall.左) nextWall.右 = true;
    if (wall.右) nextWall.左 = true;
  } else if (angle === 270) {
    if (wall.上) nextWall.左 = true;
    if (wall.左) nextWall.下 = true;
    if (wall.下) nextWall.右 = true;
    if (wall.右) nextWall.上 = true;
  } else {
    return { ...wall };
  }

  return nextWall;
}

export function canMovePortalAdjacent(ports, startX, startY, targetX, targetY, ignoreItems = false) {
  const startCell = ports.world.dungeon[startY]?.[startX];
  const targetCell = ports.world.dungeon[targetY]?.[targetX];
  if (!startCell || !targetCell) return false;

  if (
    (targetCell.关联物品?.类型 === '开关砖' && targetCell.关联物品?.阻碍怪物 && !ignoreItems) ||
    ports.cellTypes.wall === targetCell.背景类型 ||
    (ports.cellTypes.lockedDoor === targetCell.背景类型 && !ignoreItems)
  ) {
    return false;
  }
  if (targetCell.关联物品 instanceof ports.types.fence) return false;
  const dx = targetX - startX;
  const dy = targetY - startY;
  if (dx === 1 && (startCell.墙壁.右 || targetCell.墙壁.左)) return false;
  if (dx === -1 && (startCell.墙壁.左 || targetCell.墙壁.右)) return false;
  if (dy === 1 && (startCell.墙壁.下 || targetCell.墙壁.上)) return false;
  if (dy === -1 && (startCell.墙壁.上 || targetCell.墙壁.下)) return false;
  return true;
}
