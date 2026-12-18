import { shuffleInPlace } from '../../core/shuffle.js';
export function removeMazeDeadEnds(ports) {
  const removalProbability = ports.settings.pruneDeadEnds;

  const inBounds = (x, y) => x >= 0 && x < ports.world.dungeonSize && y >= 0 && y < ports.world.dungeonSize;

  const isCorridorBlock = (x, y) => {
    if (!inBounds(x + 1, y + 1)) return false;
    if (!inBounds(x, y)) return false;
    return (
      ports.world.dungeon[y][x]?.背景类型 === ports.cellTypes.corridor &&
      ports.world.dungeon[y][x + 1]?.背景类型 === ports.cellTypes.corridor &&
      ports.world.dungeon[y + 1][x]?.背景类型 === ports.cellTypes.corridor &&
      ports.world.dungeon[y + 1][x + 1]?.背景类型 === ports.cellTypes.corridor
    );
  };

  const hasAdjacentDoor = (x, y) => {
    const checkpoints = [
      { x: x, y: y - 1 },
      { x: x + 1, y: y - 1 },
      { x: x, y: y + 2 },
      { x: x + 1, y: y + 2 },
      { x: x - 1, y: y },
      { x: x - 1, y: y + 1 },
      { x: x + 2, y: y },
      { x: x + 2, y: y + 1 },
    ];
    for (const point of checkpoints) {
      if (!inBounds(point.x, point.y)) continue;
      if (ports.world.dungeon[point.y][point.x]?.背景类型 === ports.cellTypes.door) return true;
    }
    return false;
  };

  const getNeighborBlocks = (x, y) => {
    const neighbors = [];
    const directions = [
      { dx: 0, dy: -2 },
      { dx: 0, dy: 2 },
      { dx: -2, dy: 0 },
      { dx: 2, dy: 0 },
    ];
    for (const direction of directions) {
      const neighborX = x + direction.dx;
      const neighborY = y + direction.dy;
      if (isCorridorBlock(neighborX, neighborY)) neighbors.push({ x: neighborX, y: neighborY });
    }
    return neighbors;
  };

  const deleteBlock = (x, y) => {
    for (let offsetY = 0; offsetY < 2; offsetY++) {
      for (let offsetX = 0; offsetX < 2; offsetX++) {
        const cellX = x + offsetX;
        const cellY = y + offsetY;
        if (!inBounds(cellX, cellY)) continue;
        const cell = ports.world.dungeon[cellY][cellX];
        if (cell.背景类型 === ports.cellTypes.corridor) {
          cell.背景类型 = ports.cellTypes.wall;
          cell.标识 = null;
          cell.关联物品 = null;
          ports.world.roomMap[cellY][cellX] = -1;
        }
      }
    }
  };

  const leaves = [];
  for (let y = 1; y < ports.world.dungeonSize - 1; y += 2) {
    for (let x = 1; x < ports.world.dungeonSize - 1; x += 2) {
      if (!isCorridorBlock(x, y)) continue;
      if (hasAdjacentDoor(x, y)) continue;
      const neighbors = getNeighborBlocks(x, y);
      if (neighbors.length <= 1) leaves.push({ x, y });
    }
  }

  const processed = new Set();
  const key = (x, y) => `${x},${y}`;

  for (const leaf of leaves) {
    if (processed.has(key(leaf.x, leaf.y))) continue;
    if (ports.game.prng.call(void 0) >= removalProbability) continue;

    let currentX = leaf.x,
      currentY = leaf.y;

    while (isCorridorBlock(currentX, currentY) && !hasAdjacentDoor(currentX, currentY)) {
      const neighbors = getNeighborBlocks(currentX, currentY);
      if (neighbors.length > 1) break;

      deleteBlock(currentX, currentY);
      processed.add(key(currentX, currentY));

      if (neighbors.length === 0) break;

      currentX = neighbors[0].x;
      currentY = neighbors[0].y;
    }
  }
}

export function ensureMazeRoomsConnected(ports) {
  const directions = [
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
  ];

  for (const room of ports.world.roomList) {
    if (!room) continue;

    let connectedToCorridor = false;
    if (room.门) {
      for (const door of room.门) {
        for (const { dx, dy } of directions) {
          const neighborX = door.x + dx;
          const neighborY = door.y + dy;
          if (ports.world.dungeon[neighborY]?.[neighborX]?.背景类型 === ports.cellTypes.corridor) {
            connectedToCorridor = true;
            break;
          }
        }
        if (connectedToCorridor) break;
      }
    }

    if (connectedToCorridor) continue;

    ports.console.warn(`房间 ${room.id} (${room.名称}) 未连接到走廊，正在强制连接...`);

    const queue = [];
    const visited = new Set();
    const cameFrom = new Map();

    for (let roomY = room.y; roomY < room.y + room.h; roomY++) {
      for (let roomX = room.x; roomX < room.x + room.w; roomX++) {
        const roomCell = ports.world.dungeon[roomY]?.[roomX];
        if (roomCell && roomCell.背景类型 === ports.cellTypes.room) {
          for (const { dx, dy } of directions) {
            const wallX = roomX + dx;
            const wallY = roomY + dy;
            const wallKey = `${wallX},${wallY}`;

            if (
              wallX >= 0 &&
              wallX < ports.world.dungeonSize &&
              wallY >= 0 &&
              wallY < ports.world.dungeonSize &&
              ports.world.dungeon[wallY][wallX].背景类型 === ports.cellTypes.wall &&
              !visited.has(wallKey)
            ) {
              queue.push({ x: wallX, y: wallY });
              visited.add(wallKey);
              cameFrom.set(wallKey, { x: roomX, y: roomY });
            }
          }
        }
      }
    }

    if (queue.length === 0) {
      ports.console.error(`房间 ${room.id} 无法找到任何可作为起点的相邻墙壁。`);
      continue;
    }

    let end = null;
    while (queue.length > 0) {
      const current = queue.shift();

      for (const { dx, dy } of directions) {
        const neighborX = current.x + dx;
        const neighborY = current.y + dy;
        const neighborKey = `${neighborX},${neighborY}`;

        if (
          neighborX >= 0 &&
          neighborX < ports.world.dungeonSize &&
          neighborY >= 0 &&
          neighborY < ports.world.dungeonSize &&
          !visited.has(neighborKey)
        ) {
          if (ports.world.dungeon[neighborY][neighborX].背景类型 === ports.cellTypes.corridor) {
            cameFrom.set(neighborKey, current);
            end = { x: neighborX, y: neighborY };
            queue.length = 0;
            break;
          }
          if (ports.world.dungeon[neighborY][neighborX].背景类型 === ports.cellTypes.wall) {
            visited.add(neighborKey);
            cameFrom.set(neighborKey, current);
            queue.push({ x: neighborX, y: neighborY });
          }
        }
      }
    }

    if (end) {
      const path = [];
      let current = end;
      while (current) {
        path.unshift(current);
        const currentKey = `${current.x},${current.y}`;
        current = cameFrom.get(currentKey);
      }

      if (path.length > 1) {
        const doorPosition = path[1];
        const doorCell = ports.world.dungeon[doorPosition.y][doorPosition.x];

        const newDoor = new ports.types.door({
          关联房间ID: room.id,
          位置: { x: doorPosition.x, y: doorPosition.y },
        });
        doorCell.背景类型 = ports.cellTypes.door;
        doorCell.标识 = newDoor.唯一标识;
        ports.world.doorInstances.set(newDoor.唯一标识, newDoor);
        if (!room.门) room.门 = [];
        room.门.push({ x: doorPosition.x, y: doorPosition.y });

        for (let i = 2; i < path.length; i++) {
          const position = path[i];
          const cell = ports.world.dungeon[position.y][position.x];
          if (cell.背景类型 === ports.cellTypes.wall) {
            cell.背景类型 = ports.cellTypes.corridor;
          }
        }
        ports.console.log(`已为房间 ${room.id} 在 (${doorPosition.x}, ${doorPosition.y}) 创建连接通道。`);
      }
    } else {
      ports.console.error(`无法为房间 ${room.id} 找到通往走廊的路径！`);
    }
  }
}

export function connectMazeRegions(ports) {
  const connectionPoints = [];
  for (let y = 1; y < ports.world.dungeonSize - 1; y++) {
    for (let x = 1; x < ports.world.dungeonSize - 1; x++) {
      if (ports.world.dungeon[y][x].背景类型 !== ports.cellTypes.wall) continue;

      const adjacentRegions = new Set();
      const directions = [
        { x: 0, y: -1 },
        { x: 0, y: 1 },
        { x: -1, y: 0 },
        { x: 1, y: 0 },
      ];
      for (const direction of directions) {
        const neighborCell = ports.world.dungeon[y + direction.y][x + direction.x];
        if (ports.world.roomMap[y + direction.y][x + direction.x] >= 0) {
          adjacentRegions.add(ports.world.roomMap[y + direction.y][x + direction.x]);
        }
      }

      if (adjacentRegions.size > 1) connectionPoints.push({ x, y, regions: adjacentRegions });
    }
  }
  shuffleInPlace(connectionPoints, () => ports.game.prng.call(void 0));

  const mergedRegions = new Map();
  for (let i = 0; i <= ports.world.roomList.length + ports.generation.fillMaze.length; i++) {
    mergedRegions.set(i, i);
  }

  const findRoot = (region) => {
    if (!mergedRegions.has(region) || mergedRegions.get(region) === region) return region;
    const root = findRoot(mergedRegions.get(region));
    mergedRegions.set(region, root);
    return root;
  };

  for (const connectionPoint of connectionPoints) {
    const roots = Array.from(connectionPoint.regions).map(findRoot);
    const uniqueRoots = new Set(roots);

    // Join the regions only when a door really exists: v1535 merged first, so a failed door left
    // the regions disconnected while every later candidate between them was skipped.
    if (
      uniqueRoots.size > 1 &&
      ports.generation.placeDoor.call(void 0, connectionPoint.x, connectionPoint.y)
    ) {
      const representativeRoot = uniqueRoots.values().next().value;
      uniqueRoots.forEach((root) => mergedRegions.set(root, representativeRoot));
    }
  }
  const extraConnectionProbability = 0.08;
  for (const connectionPoint of connectionPoints) {
    if (ports.game.prng.call(void 0) < extraConnectionProbability) {
      ports.generation.placeDoor.call(void 0, connectionPoint.x, connectionPoint.y);
    }
  }
}

/** Returns whether a two-cell door was actually placed. */
export function placeMazeDoor(ports, x, y) {
  if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) return false;
  const cell = ports.world.dungeon[y]?.[x];
  if (!cell || cell.背景类型 !== ports.cellTypes.wall) return false;

  let adjacentX = -1,
    adjacentY = -1;
  let mainDoorOrientation = 'NS';

  const leftRegion = ports.world.roomMap[y]?.[x - 1];
  const rightRegion = ports.world.roomMap[y]?.[x + 1];
  const upRegion = ports.world.roomMap[y - 1]?.[x];
  const downRegion = ports.world.roomMap[y + 1]?.[x];

  if (leftRegion !== -1 && rightRegion !== -1 && leftRegion !== rightRegion) {
    mainDoorOrientation = 'EW';
    adjacentX = x;
    adjacentY = y + 1;
  } else if (upRegion !== -1 && downRegion !== -1 && upRegion !== downRegion) {
    mainDoorOrientation = 'NS';
    adjacentX = x + 1;
    adjacentY = y;
  } else {
    ports.console.warn(`无法确定门 (${x},${y}) 的朝向，将默认创建垂直门。`);
    mainDoorOrientation = 'NS';
    adjacentX = x + 1;
    adjacentY = y;
  }

  let adjacentCell = ports.world.dungeon[adjacentY]?.[adjacentX];
  if (!adjacentCell || adjacentCell.背景类型 !== ports.cellTypes.wall) {
    // The partner wall may sit on the other side of the door cell; v1535 only tried one side.
    const otherX = mainDoorOrientation === 'EW' ? x : x - 1;
    const otherY = mainDoorOrientation === 'EW' ? y - 1 : y;
    const otherCell = ports.world.dungeon[otherY]?.[otherX];
    if (!otherCell || otherCell.背景类型 !== ports.cellTypes.wall) {
      ports.console.warn(`无法为迷宫门 (${x},${y}) 找到配对单元格 at (${adjacentX}, ${adjacentY})。`);
      return false;
    }
    adjacentX = otherX;
    adjacentY = otherY;
    adjacentCell = otherCell;
  }

  let associatedRoom = null;
  const directions = [
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
  ];
  for (const direction of directions) {
    const neighborX = x + direction.dx;
    const neighborY = y + direction.dy;
    if (ports.world.dungeon[neighborY]?.[neighborX]?.背景类型 === ports.cellTypes.room) {
      associatedRoom = ports.world.roomList.find(
        (room) => room.id === ports.world.roomMap[neighborY][neighborX],
      );
      break;
    }
  }

  const newDoor = new ports.types.door({
    关联房间ID: associatedRoom?.id ?? -1,
    位置: { x, y },
  });
  ports.world.doorInstances.set(newDoor.唯一标识, newDoor);
  if (associatedRoom && !associatedRoom.门.some((door) => door.x === x && door.y === y)) {
    associatedRoom.门.push({ x, y });
    associatedRoom.门.push({ x: adjacentX, y: adjacentY });
  }

  const cellsToUpdate = [
    { cell, partnerX: adjacentX, partnerY: adjacentY },
    { cell: adjacentCell, partnerX: x, partnerY: y },
  ];

  cellsToUpdate.forEach(({ cell: doorCell, partnerX, partnerY }) => {
    doorCell.背景类型 = ports.cellTypes.door;
    doorCell.标识 = newDoor.唯一标识;
    doorCell.关联物品 = null;
    doorCell.墙壁 = { 上: false, 右: false, 下: false, 左: false };
    doorCell.配对单元格位置 = { x: partnerX, y: partnerY };
    doorCell.isOneWay = false;
    doorCell.oneWayAllowedDirection = null;
    doorCell.doorOrientation = mainDoorOrientation;

    const cellX = doorCell.x;
    const cellY = doorCell.y;
    if (ports.world.dungeon[cellY]?.[cellX + 1]) ports.world.dungeon[cellY][cellX + 1].墙壁.左 = false;
    if (ports.world.dungeon[cellY]?.[cellX - 1]) ports.world.dungeon[cellY][cellX - 1].墙壁.右 = false;
    if (ports.world.dungeon[cellY + 1]?.[cellX]) ports.world.dungeon[cellY + 1][cellX].墙壁.上 = false;
    if (ports.world.dungeon[cellY - 1]?.[cellX]) ports.world.dungeon[cellY - 1][cellX].墙壁.下 = false;
  });
  return true;
}
