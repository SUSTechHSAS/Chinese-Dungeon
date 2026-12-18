export function isRoomRegionAvailable(ports, x, y, width, height) {
  for (let row = y; row < y + height; row++) {
    for (let column = x; column < x + width; column++) {
      if (
        row >= ports.world.dungeonSize ||
        column >= ports.world.dungeonSize ||
        ports.world.dungeon[row][column].背景类型 !== ports.cellTypes.wall
      ) {
        return false;
      }
    }
  }

  const buffer = 2;
  const xStart = Math.max(0, x - buffer);
  const xEnd = Math.min(ports.world.dungeonSize - 1, x + width - 1 + buffer);
  const yStart = Math.max(0, y - buffer);
  const yEnd = Math.min(ports.world.dungeonSize - 1, y + height - 1 + buffer);

  for (let row = yStart; row <= yEnd; row++) {
    for (let column = xStart; column <= xEnd; column++) {
      let dx = 0;
      let dy = 0;
      if (column < x) dx = x - column;
      else if (column >= x + width) dx = column - (x + width - 1);

      if (row < y) dy = y - row;
      else if (row >= y + height) dy = row - (y + height - 1);

      const distance = dx + dy;
      if (distance <= buffer && ports.world.dungeon[row][column].背景类型 !== ports.cellTypes.wall) {
        return false;
      }
    }
  }

  return true;
}

export function placeRoom(ports, room) {
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      const cell = ports.world.dungeon[y][x];
      cell.背景类型 = ports.cellTypes.room;
      ports.world.roomMap[y][x] = room.id;
      cell.墙壁 = {
        上: y === room.y,
        下: y === room.y + room.h - 1,
        左: x === room.x,
        右: x === room.x + room.w - 1,
      };
    }
  }
  room.已解锁 = false;
  return true;
}

export function updateRoomWalls(ports, room) {
  room.门.forEach((door) => {
    const { x, y } = door;
    if (y + 1 < ports.world.dungeonSize) ports.world.dungeon[y + 1][x].墙壁.上 = false;
    if (y - 1 >= 0) ports.world.dungeon[y - 1][x].墙壁.下 = false;
    if (x + 1 < ports.world.dungeonSize) ports.world.dungeon[y][x + 1].墙壁.左 = false;
    if (x - 1 >= 0) ports.world.dungeon[y][x - 1].墙壁.右 = false;
  });
}

export function generateWalls(ports) {
  for (let y = 0; y < ports.world.dungeonSize; y++) {
    for (let x = 0; x < ports.world.dungeonSize; x++) {
      const currentCell = ports.world.dungeon[y][x];
      if (currentCell.是否强制墙壁) {
        continue;
      }
      if (
        [ports.cellTypes.wall, ports.cellTypes.corridor, ports.cellTypes.room].includes(currentCell.背景类型)
      ) {
        ports.world.dungeon[y][x].墙壁 = {
          上:
            y > 0 &&
            ports.world.dungeon[y - 1][x].背景类型 !== ports.world.dungeon[y][x].背景类型 &&
            [ports.cellTypes.wall, ports.cellTypes.corridor, ports.cellTypes.room].includes(
              ports.world.dungeon[y - 1][x].背景类型,
            ),
          下:
            y < ports.world.dungeonSize - 1 &&
            ports.world.dungeon[y + 1][x].背景类型 !== ports.world.dungeon[y][x].背景类型 &&
            [ports.cellTypes.wall, ports.cellTypes.corridor, ports.cellTypes.room].includes(
              ports.world.dungeon[y + 1][x].背景类型,
            ),
          左:
            x > 0 &&
            ports.world.dungeon[y][x - 1].背景类型 !== ports.world.dungeon[y][x].背景类型 &&
            [ports.cellTypes.wall, ports.cellTypes.corridor, ports.cellTypes.room].includes(
              ports.world.dungeon[y][x - 1].背景类型,
            ),
          右:
            x < ports.world.dungeonSize - 1 &&
            ports.world.dungeon[y][x + 1].背景类型 !== ports.world.dungeon[y][x].背景类型 &&
            [ports.cellTypes.wall, ports.cellTypes.corridor, ports.cellTypes.room].includes(
              ports.world.dungeon[y][x + 1].背景类型,
            ),
        };
      } else {
        ports.world.dungeon[y][x].墙壁 = {
          上: y > 0 && ports.world.dungeon[y - 1][x].背景类型 === ports.cellTypes.wall,
          下:
            y < ports.world.dungeonSize - 1 &&
            ports.world.dungeon[y + 1][x].背景类型 === ports.cellTypes.wall,
          左: x > 0 && ports.world.dungeon[y][x - 1].背景类型 === ports.cellTypes.wall,
          右:
            x < ports.world.dungeonSize - 1 &&
            ports.world.dungeon[y][x + 1].背景类型 === ports.cellTypes.wall,
        };
      }
    }
  }
  for (let y = 0; y < ports.world.dungeonSize; y++) {
    for (let x = 0; x < ports.world.dungeonSize; x++) {
      const currentCell = ports.world.dungeon[y]?.[x];
      if (!currentCell) continue;

      const pairedPosition = currentCell.配对单元格位置;
      if (
        pairedPosition &&
        [ports.cellTypes.corridor, ports.cellTypes.door, ports.cellTypes.lockedDoor].includes(
          currentCell.背景类型,
        )
      ) {
        const pairedCell = ports.world.dungeon[pairedPosition.y]?.[pairedPosition.x];
        if (pairedCell && pairedCell.背景类型 === currentCell.背景类型) {
          if (pairedPosition.x > x) {
            currentCell.墙壁.右 = false;
            pairedCell.墙壁.左 = false;
          } else if (pairedPosition.x < x) {
            currentCell.墙壁.左 = false;
            pairedCell.墙壁.右 = false;
          } else if (pairedPosition.y > y) {
            currentCell.墙壁.下 = false;
            pairedCell.墙壁.上 = false;
          } else if (pairedPosition.y < y) {
            currentCell.墙壁.上 = false;
            pairedCell.墙壁.下 = false;
          }
        }
      }
    }
  }
}

export function isWithinAnyRoom(ports, x, y) {
  return ports.world.roomList.some((room) => x >= room.x && x < room.x + room.w && y >= room.y && y < room.h);
}
