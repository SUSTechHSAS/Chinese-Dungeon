import { shuffleInPlace } from '../../core/shuffle.js';
export function traceDistancePath(ports, endX, endY, distanceMap) {
  const path = [];
  let currentX = endX;
  let currentY = endY;
  const endDistance = distanceMap[currentY][currentX];

  if (endDistance === Infinity) return [];

  path.push({ x: currentX, y: currentY });

  while (distanceMap[currentY][currentX] > 0) {
    const directions = [
      { dx: 0, dy: -1 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 1, dy: 0 },
    ];
    let foundPrevious = false;
    for (const { dx, dy } of directions) {
      const previousX = currentX + dx;
      const previousY = currentY + dy;
      if (
        previousX >= 0 &&
        previousX < ports.world.dungeonSize &&
        previousY >= 0 &&
        previousY < ports.world.dungeonSize
      ) {
        if (distanceMap[previousY][previousX] === distanceMap[currentY][currentX] - 1) {
          currentX = previousX;
          currentY = previousY;
          path.push({ x: currentX, y: currentY });
          foundPrevious = true;
          break;
        }
      }
    }
    if (!foundPrevious) break;
  }
  return path.reverse();
}

export function generateRedBlueSwitchPuzzle(ports, distanceMap) {
  let farthestDistance = -1;
  let farthestRoom = null;
  const availableRooms = ports.world.roomList.filter((room) => room && room.id !== 0 && room.类型 === '房间');

  availableRooms.forEach((room) => {
    const centerX = room.x + Math.floor(room.w / 2);
    const centerY = room.y + Math.floor(room.h / 2);
    const distance = distanceMap[centerY]?.[centerX];
    if (distance !== undefined && distance !== Infinity && distance > farthestDistance) {
      farthestDistance = distance;
      farthestRoom = room;
    }
  });

  if (!farthestRoom) return;

  const endCenterX = farthestRoom.x + Math.floor(farthestRoom.w / 2);
  const endCenterY = farthestRoom.y + Math.floor(farthestRoom.h / 2);
  const keyPath = ports.generation.tracePath.call(void 0, endCenterX, endCenterY, distanceMap);

  if (keyPath.length < 20) return;

  const pathStartIndex = Math.floor(keyPath.length * 0.3);
  const pathEndIndex = Math.floor(keyPath.length * 0.7);
  const obstacleCandidates = [];

  for (let i = pathStartIndex; i < pathEndIndex; i++) {
    const position = keyPath[i];
    if (ports.world.dungeon[position.y][position.x].背景类型 === ports.cellTypes.corridor) {
      obstacleCandidates.push({ position: position, index: i });
    }
  }

  shuffleInPlace(obstacleCandidates, () => ports.game.prng.call(void 0));

  let finalObstacle = null;
  let finalSwitchRoom = null;

  for (const candidate of obstacleCandidates) {
    const obstacleDistance = distanceMap[candidate.position.y][candidate.position.x];
    const keyPathRoomIds = new Set(keyPath.map((position) => ports.world.roomMap[position.y][position.x]));

    const switchCandidateRooms = ports.world.roomList.filter((room) => {
      if (!room || room.类型 !== '房间' || keyPathRoomIds.has(room.id)) return false;

      const roomCenterDistance =
        distanceMap[room.y + Math.floor(room.h / 2)][room.x + Math.floor(room.w / 2)];
      return roomCenterDistance < obstacleDistance;
    });

    if (switchCandidateRooms.length > 0) {
      finalObstacle = candidate;
      finalSwitchRoom =
        switchCandidateRooms[Math.floor(ports.game.prng.call(void 0) * switchCandidateRooms.length)];
      break;
    }
  }

  if (!finalObstacle || !finalSwitchRoom) return;

  const switchInstance = new ports.types.redBlueSwitch({});
  const targetRoom = finalSwitchRoom;
  for (let y = targetRoom.y; y < targetRoom.y + targetRoom.h; y++) {
    for (let x = targetRoom.x; x < targetRoom.x + targetRoom.w; x++) {
      const cell = ports.world.dungeon[y]?.[x];
      if (cell && cell.关联物品 instanceof ports.types.redBlueSwitch) {
        finalSwitchRoom = null;
      }
    }
  }
  if (finalSwitchRoom) ports.placement.placeItemInRoom.call(void 0, switchInstance, finalSwitchRoom);
  ports.console.log(`已在房间 ${finalSwitchRoom?.id} 生成红蓝开关`);
  let isVertical = true;
  const previousNode = keyPath[finalObstacle.index - 1];
  const nextNode = keyPath[finalObstacle.index + 1];
  if (previousNode && nextNode && previousNode.y === nextNode.y) {
    isVertical = false;
  }

  const obstacleCenter = finalObstacle.position;
  const cellsToFill = [obstacleCenter];
  const BlockType = ports.game.prng.call(void 0) > 0.5 ? ports.types.blueBlock : ports.types.redBlock;

  if (isVertical) {
    for (let dx = -1; dx <= 1; dx += 2) {
      for (let i = 1; i < 100; i++) {
        const scanX = obstacleCenter.x + i * dx;
        const scanY = obstacleCenter.y;
        const cell = ports.world.dungeon[scanY]?.[scanX];
        if (cell && cell.背景类型 === ports.cellTypes.corridor) {
          cellsToFill.push({ x: scanX, y: scanY });
        } else {
          break;
        }
      }
    }
  } else {
    for (let dy = -1; dy <= 1; dy += 2) {
      for (let i = 1; i < 100; i++) {
        const scanX = obstacleCenter.x;
        const scanY = obstacleCenter.y + i * dy;
        const cell = ports.world.dungeon[scanY]?.[scanX];
        if (cell && cell.背景类型 === ports.cellTypes.corridor) {
          cellsToFill.push({ x: scanX, y: scanY });
        } else {
          break;
        }
      }
    }
  }

  let placedBlocks = 0;
  cellsToFill.forEach((coordinates) => {
    if (ports.placement.placeItemInCell.call(void 0, new BlockType({}), coordinates.x, coordinates.y)) {
      placedBlocks++;
    }
  });

  if (placedBlocks > 0) {
    ports.console.log(`已在关键路径上生成了由 ${placedBlocks} 块砖块构成的障碍墙`);
  }
}
