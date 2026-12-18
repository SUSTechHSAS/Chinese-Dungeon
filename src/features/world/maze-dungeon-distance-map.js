export function calculateMazeDistanceMap(ports, startX, startY) {
  const distanceMap = Array(ports.world.dungeonSize)
    .fill(null)
    .map(() => Array(ports.world.dungeonSize).fill(Infinity));
  const queue = [[startX, startY, 0]];
  distanceMap[startY][startX] = 0;
  const visited = new Set([`${startX},${startY}`]);
  const directions = [
    { dx: 0, dy: -1, wall: '上', reverseWall: '下' },
    { dx: 0, dy: 1, wall: '下', reverseWall: '上' },
    { dx: -1, dy: 0, wall: '左', reverseWall: '右' },
    { dx: 1, dy: 0, wall: '右', reverseWall: '左' },
  ];

  while (queue.length > 0) {
    const [x, y, distance] = queue.shift();
    for (const direction of directions) {
      const nextX = x + direction.dx;
      const nextY = y + direction.dy;
      if (nextX < 0 || nextX >= ports.world.dungeonSize || nextY < 0 || nextY >= ports.world.dungeonSize)
        continue;

      const key = `${nextX},${nextY}`;
      if (visited.has(key)) continue;

      const currentCell = ports.world.dungeon[y]?.[x];
      const nextCell = ports.world.dungeon[nextY]?.[nextX];
      if (
        currentCell &&
        nextCell &&
        ![ports.cellTypes.wall, ports.cellTypes.lockedDoor].includes(nextCell.背景类型) &&
        !currentCell.墙壁[direction.wall] &&
        !nextCell.墙壁[direction.reverseWall] &&
        !(nextCell.关联物品?.类型 === '开关砖')
      ) {
        distanceMap[nextY][nextX] = distance + 1;
        visited.add(key);
        queue.push([nextX, nextY, distance + 1]);
      }
    }
  }
  return distanceMap;
}
