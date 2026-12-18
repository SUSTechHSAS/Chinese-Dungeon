export function findRoomEntrances(ports, room, avoidDirection = {}) {
  const { x, y, w, h } = room;
  const candidates = [];

  if (!avoidDirection.上 && y > 0) {
    for (let i = x + 1; i < x + w - 1; i++) {
      if (ports.world.dungeon[y - 1][i].背景类型 === ports.cellTypes.wall) {
        candidates.push({ x: i, y: y - 1 });
      }
    }
  }
  if (!avoidDirection.下 && y + h < ports.world.dungeonSize - 1) {
    for (let i = x + 1; i < x + w - 1; i++) {
      if (ports.world.dungeon[y + h][i].背景类型 === ports.cellTypes.wall) {
        candidates.push({ x: i, y: y + h });
      }
    }
  }
  if (!avoidDirection.左 && x > 0) {
    for (let i = y + 1; i < y + h - 1; i++) {
      if (ports.world.dungeon[i][x - 1].背景类型 === ports.cellTypes.wall) {
        candidates.push({ x: x - 1, y: i });
      }
    }
  }
  if (!avoidDirection.右 && x + w < ports.world.dungeonSize - 1) {
    for (let i = y + 1; i < y + h - 1; i++) {
      if (ports.world.dungeon[i][x + w].背景类型 === ports.cellTypes.wall) {
        candidates.push({ x: x + w, y: i });
      }
    }
  }
  return candidates;
}

export function connectRooms(ports, roomA, roomB, attempt = 0) {
  if (!roomA || !roomB) return;
  if (attempt >= 6) {
    roomA = ports.world.roomList[Math.floor(ports.random() * (ports.world.roomList.length - 2))];
  }
  if (attempt >= 12) return;
  const relative = {
    左: roomA.x < roomB.x,
    右: roomA.x > roomB.x,
    上: roomA.y < roomB.y,
    下: roomA.y > roomB.y,
  };

  const avoidDirection = {
    起始: {
      左: relative.左,
      右: relative.右,
      上: relative.上,
      下: relative.下,
    },
    结束: {
      左: relative.右,
      右: relative.左,
      上: relative.下,
      下: relative.上,
    },
  };

  const startCandidates = Reflect.apply(ports.rules.getFindRoomEntrances(), undefined, [
    roomA,
    avoidDirection.起始,
  ]);
  const endCandidates = Reflect.apply(ports.rules.getFindRoomEntrances(), undefined, [
    roomB,
    avoidDirection.结束,
  ]);
  if (!startCandidates || !endCandidates) return;

  let start = null;
  let end = null;
  let shortestDistance = Infinity;
  for (const roomStart of startCandidates) {
    for (const roomEnd of endCandidates) {
      const distance = Math.abs(roomStart.x - roomEnd.x) + Math.abs(roomStart.y - roomEnd.y);
      if (distance < shortestDistance) {
        shortestDistance = distance;
        start = roomStart;
        end = roomEnd;
      }
    }
  }
  if (!start || !end) return;

  let current = { x: start.x, y: start.y };
  const path = [current];
  const doors = [];
  let insideRoom = false;
  let enteredRoom = null;
  doors.push({ x: start.x, y: start.y, 进入的房间: roomA });

  const xAxisFirst = Math.abs(end.x - start.x) > Math.abs(end.y - start.y);
  let previous = current;
  while (current.x !== end.x || current.y !== end.y) {
    const dx = end.x - current.x;
    const dy = end.y - current.y;
    if (xAxisFirst && dx !== 0) current.x += dx > 0 ? 1 : -1;
    else if (dy !== 0) current.y += dy > 0 ? 1 : -1;
    else if (!xAxisFirst && dx !== 0) current.x += dx > 0 ? 1 : -1;

    let nearbyDoorCount = [
      { x: current.x, y: current.y - 1 },
      { x: current.x, y: current.y + 1 },
      { x: current.x - 1, y: current.y },
      { x: current.x + 1, y: current.y },
    ].reduce((count, position) => {
      if (
        position.x >= 0 &&
        position.x < ports.world.dungeonSize &&
        position.y >= 0 &&
        position.y < ports.world.dungeonSize
      ) {
        return count + (ports.world.dungeon[position.y][position.x].背景类型 === ports.cellTypes.door);
      }
      return count;
    }, 0);

    const collisionRoom = ports.world.roomList.find(
      (room) =>
        current.x >= room.x &&
        current.x <= room.x + room.w - 1 &&
        current.y >= room.y &&
        current.y <= room.y + room.h - 1 &&
        room !== roomA,
    );
    if (collisionRoom && !insideRoom) {
      insideRoom = true;
      enteredRoom = collisionRoom;
      doors.push({ x: previous.x, y: previous.y, 进入的房间: enteredRoom });
      nearbyDoorCount -= 1;
    } else if (!collisionRoom && insideRoom) {
      if (current.x !== end.x && current.y !== end.y) {
        doors.push({ x: current.x, y: current.y, 进入的房间: enteredRoom });
        path.push({ x: current.x, y: current.y });
        insideRoom = false;
      }
      nearbyDoorCount -= 1;
    }
    if (ports.world.dungeon[current.y][current.x].背景类型 === ports.cellTypes.door || nearbyDoorCount > 1) {
      const path = [];
      const doors = [];
      return Reflect.apply(ports.rules.getConnectRooms(), undefined, [roomA, roomB, attempt + 1]);
    }
    if (
      path.length === 0 &&
      ports.world.dungeon[current.y][current.x].背景类型 === ports.cellTypes.corridor
    ) {
      const path = [];
      const doors = [];
      return Reflect.apply(ports.rules.getConnectRooms(), undefined, [roomA, roomB, attempt + 1]);
    }
    if (!insideRoom) path.push({ x: current.x, y: current.y });
    previous = { x: current.x, y: current.y };
  }

  if (!insideRoom) {
    doors.push({ x: end.x, y: end.y, 进入的房间: roomB });
    path.push(end);
  }
  doors.forEach((door) => {
    Reflect.apply(ports.rules.getPlaceDoor(), undefined, [door.x, door.y, door.进入的房间]);
  });
  return path;
}

export function generateCorridor(ports, path) {
  for (let i = 0; i < path.length; i++) {
    const { x, y } = path[i];
    let adjacentX = x;
    let adjacentY = y;
    if (i < path.length - 1) {
      const nextX = path[i + 1].x;
      const nextY = path[i + 1].y;
      if (nextX === x) adjacentX = x + 1;
      else adjacentY = y + 1;
    } else if (i > 0) {
      const previousX = path[i - 1].x;
      const previousY = path[i - 1].y;
      if (previousX === x) adjacentX = x + 1;
      else adjacentY = y + 1;
    }

    if (ports.world.dungeon[y]?.[x] && ports.world.dungeon[y][x].背景类型 === ports.cellTypes.wall) {
      ports.world.dungeon[y][x].背景类型 = ports.cellTypes.corridor;
      ports.world.dungeon[y][x].墙壁 = { 上: false, 右: false, 下: false, 左: false };
      ports.world.dungeon[y][x].配对单元格位置 = { x: adjacentX, y: adjacentY };
    }

    if (
      adjacentX >= 0 &&
      adjacentX < ports.world.dungeonSize &&
      adjacentY >= 0 &&
      adjacentY < ports.world.dungeonSize &&
      ports.world.dungeon[adjacentY]?.[adjacentX]
    ) {
      if (ports.world.dungeon[adjacentY][adjacentX].背景类型 === ports.cellTypes.wall) {
        ports.world.dungeon[adjacentY][adjacentX].背景类型 = ports.cellTypes.corridor;
        ports.world.dungeon[adjacentY][adjacentX].墙壁 = { 上: false, 右: false, 下: false, 左: false };
        ports.world.dungeon[adjacentY][adjacentX].配对单元格位置 = { x, y };
      }
    }
  }

  path.forEach(({ x, y }) => {
    if (!ports.world.dungeon[y]?.[x] || ports.world.dungeon[y][x].背景类型 !== ports.cellTypes.corridor) {
      return;
    }
    const adjacentPosition = ports.world.dungeon[y][x].配对单元格位置;
    if (
      adjacentPosition &&
      ports.world.dungeon[adjacentPosition.y]?.[adjacentPosition.x]?.背景类型 === ports.cellTypes.corridor
    ) {
      if (adjacentPosition.x > x) {
        ports.world.dungeon[y][x].墙壁.右 = false;
        ports.world.dungeon[adjacentPosition.y][adjacentPosition.x].墙壁.左 = false;
      } else if (adjacentPosition.x < x) {
        ports.world.dungeon[y][x].墙壁.左 = false;
        ports.world.dungeon[adjacentPosition.y][adjacentPosition.x].墙壁.右 = false;
      } else if (adjacentPosition.y > y) {
        ports.world.dungeon[y][x].墙壁.下 = false;
        ports.world.dungeon[adjacentPosition.y][adjacentPosition.x].墙壁.上 = false;
      } else if (adjacentPosition.y < y) {
        ports.world.dungeon[y][x].墙壁.上 = false;
        ports.world.dungeon[adjacentPosition.y][adjacentPosition.x].墙壁.下 = false;
      }
    }
    const previousIndex = path.findIndex((position) => position.x === x && position.y === y) - 1;
    if (previousIndex >= 0) {
      const previous = path[previousIndex];
      if (ports.world.dungeon[previous.y]?.[previous.x]?.背景类型 === ports.cellTypes.corridor) {
        if (previous.x === x) {
          if (previous.y < y) {
            ports.world.dungeon[y][x].墙壁.上 = false;
            ports.world.dungeon[previous.y][previous.x].墙壁.下 = false;
          } else {
            ports.world.dungeon[y][x].墙壁.下 = false;
            ports.world.dungeon[previous.y][previous.x].墙壁.上 = false;
          }
        } else if (previous.x < x) {
          ports.world.dungeon[y][x].墙壁.左 = false;
          ports.world.dungeon[previous.y][previous.x].墙壁.右 = false;
        } else {
          ports.world.dungeon[y][x].墙壁.右 = false;
          ports.world.dungeon[previous.y][previous.x].墙壁.左 = false;
        }
        const previousAdjacent = ports.world.dungeon[previous.y]?.[previous.x]?.配对单元格位置;
        const currentAdjacent = ports.world.dungeon[y]?.[x]?.配对单元格位置;
        if (
          previousAdjacent &&
          currentAdjacent &&
          ports.world.dungeon[previousAdjacent.y]?.[previousAdjacent.x]?.背景类型 ===
            ports.cellTypes.corridor &&
          ports.world.dungeon[currentAdjacent.y]?.[currentAdjacent.x]?.背景类型 === ports.cellTypes.corridor
        ) {
          if (previousAdjacent.x === currentAdjacent.x) {
            if (previousAdjacent.y < currentAdjacent.y) {
              ports.world.dungeon[currentAdjacent.y][currentAdjacent.x].墙壁.上 = false;
              ports.world.dungeon[previousAdjacent.y][previousAdjacent.x].墙壁.下 = false;
            } else {
              ports.world.dungeon[currentAdjacent.y][currentAdjacent.x].墙壁.下 = false;
              ports.world.dungeon[previousAdjacent.y][previousAdjacent.x].墙壁.上 = false;
            }
          } else if (previousAdjacent.x < currentAdjacent.x) {
            ports.world.dungeon[currentAdjacent.y][currentAdjacent.x].墙壁.左 = false;
            ports.world.dungeon[previousAdjacent.y][previousAdjacent.x].墙壁.右 = false;
          } else {
            ports.world.dungeon[currentAdjacent.y][currentAdjacent.x].墙壁.右 = false;
            ports.world.dungeon[previousAdjacent.y][previousAdjacent.x].墙壁.左 = false;
          }
        }
      }
    }
  });
}

export function addExtraCorridors(ports, roomList, count, connectedPairs) {
  let addedCount = 0;
  let attemptCount = 0;

  while (addedCount < count && attemptCount < 100) {
    attemptCount++;

    const roomA = roomList[Math.floor(ports.random() * roomList.length)];
    const roomB = roomList[Math.floor(ports.random() * roomList.length)];
    if (roomA === roomB) continue;

    const roomPairId = [roomA.id, roomB.id].sort().join('-');
    if (connectedPairs.has(roomPairId)) {
      continue;
    }

    const path = Reflect.apply(ports.rules.getConnectRooms(), undefined, [roomA, roomB]);

    if (path) {
      connectedPairs.add(roomPairId);
      Reflect.apply(ports.rules.getGenerateCorridor(), undefined, [path]);
      addedCount++;
    }
  }
}
