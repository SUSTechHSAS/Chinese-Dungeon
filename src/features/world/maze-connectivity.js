export function checkMazeRoomConnectivity(ports, room) {
  const wallType = ports.cellTypes.wall;
  const floorType = ports.cellTypes.room;
  void wallType;

  const floorCells = [];
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      if (ports.world.地牢[y]?.[x]?.背景类型 === floorType) floorCells.push({ x, y });
    }
  }

  if (floorCells.length === 0) return true;

  const start = floorCells[0];
  const queue = [start];
  const visited = new Set([`${start.x},${start.y}`]);
  let reachableCount = 0;

  while (queue.length > 0) {
    const current = queue.shift();
    reachableCount++;

    const directions = [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ];
    for (const [dx, dy] of directions) {
      const neighborX = current.x + dx;
      const neighborY = current.y + dy;
      const key = `${neighborX},${neighborY}`;

      if (
        neighborX >= room.x &&
        neighborX < room.x + room.w &&
        neighborY >= room.y &&
        neighborY < room.y + room.h &&
        ports.world.地牢[neighborY]?.[neighborX]?.背景类型 === floorType &&
        !visited.has(key)
      ) {
        visited.add(key);
        queue.push({ x: neighborX, y: neighborY });
      }
    }
  }

  return reachableCount === floorCells.length;
}
