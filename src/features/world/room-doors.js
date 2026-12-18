export function placeRoomDoor(ports, x, y, targetRoom) {
  if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) return;

  let adjacentX = -1;
  let adjacentY = -1;
  let isVerticalDoor = false;
  const leftCell = ports.world.dungeon[y]?.[x - 1];
  const rightCell = ports.world.dungeon[y]?.[x + 1];
  if (
    (leftCell && leftCell.背景类型 !== ports.cellTypes.wall) ||
    (rightCell && rightCell.背景类型 !== ports.cellTypes.wall)
  ) {
    const upCell = ports.world.dungeon[y - 1]?.[x];
    const downCell = ports.world.dungeon[y + 1]?.[x];
    if (
      (upCell && upCell.背景类型 !== ports.cellTypes.wall) ||
      (downCell && downCell.背景类型 !== ports.cellTypes.wall)
    ) {
      adjacentX = -1;
      adjacentY = -1;
    } else {
      isVerticalDoor = true;
      adjacentY = y + 1;
      adjacentX = x;
    }
  } else {
    const upCell = ports.world.dungeon[y - 1]?.[x];
    const downCell = ports.world.dungeon[y + 1]?.[x];
    if (
      (upCell && upCell.背景类型 !== ports.cellTypes.wall) ||
      (downCell && downCell.背景类型 !== ports.cellTypes.wall)
    ) {
      isVerticalDoor = false;
      adjacentX = x + 1;
      adjacentY = y;
    } else {
      adjacentX = -1;
      adjacentY = -1;
    }
  }

  const newDoor = new ports.types.door({
    关联房间ID: targetRoom.id,
    位置: { x, y },
  });
  let mainDoorOrientation = null;
  if (isVerticalDoor) mainDoorOrientation = 'EW';
  else mainDoorOrientation = 'NS';

  if (ports.world.dungeon[y]?.[x]) {
    ports.world.dungeon[y][x].标识 = newDoor.唯一标识;
    ports.world.dungeon[y][x].关联物品 = null;
    ports.world.dungeon[y][x].背景类型 = ports.cellTypes.door;
    ports.world.dungeon[y][x].墙壁 = { 上: false, 右: false, 下: false, 左: false };
    if (ports.world.dungeon[y]?.[x + 1]) ports.world.dungeon[y][x + 1].墙壁.左 = false;
    if (ports.world.dungeon[y]?.[x - 1]) ports.world.dungeon[y][x - 1].墙壁.右 = false;
    if (ports.world.dungeon[y + 1]?.[x]) ports.world.dungeon[y + 1][x].墙壁.上 = false;
    if (ports.world.dungeon[y - 1]?.[x]) ports.world.dungeon[y - 1][x].墙壁.下 = false;
    ports.world.dungeon[y][x].配对单元格位置 = { x: adjacentX, y: adjacentY };
    ports.world.dungeon[y][x].isOneWay = false;
    ports.world.dungeon[y][x].oneWayAllowedDirection = null;
    ports.world.dungeon[y][x].doorOrientation = mainDoorOrientation;
    ports.world.dungeon[y][x].主 = true;
  } else {
    ports.console.error(`尝试在无效位置 (${x}, ${y}) 放置门`);
    return;
  }

  let pairedDoorPlaced = false;
  if (
    adjacentX >= 0 &&
    adjacentX < ports.world.dungeonSize &&
    adjacentY >= 0 &&
    adjacentY < ports.world.dungeonSize &&
    ports.world.dungeon[adjacentY]?.[adjacentX]
  ) {
    const pairedDoor = new ports.types.door({
      关联房间ID: targetRoom.id,
      位置: { x: adjacentX, y: adjacentY },
    });
    if (ports.world.dungeon[adjacentY][adjacentX].背景类型 === ports.cellTypes.wall) {
      ports.world.dungeon[adjacentY][adjacentX].标识 = pairedDoor.唯一标识;
      ports.world.dungeon[adjacentY][adjacentX].关联物品 = null;
      ports.world.dungeon[adjacentY][adjacentX].背景类型 = ports.cellTypes.door;
      ports.world.dungeon[adjacentY][adjacentX].墙壁 = { 上: false, 右: false, 下: false, 左: false };
      ports.world.dungeon[adjacentY][adjacentX].配对单元格位置 = { x, y };
      ports.world.dungeon[adjacentY][adjacentX].isOneWay = false;
      ports.world.dungeon[adjacentY][adjacentX].oneWayAllowedDirection = null;
      ports.world.dungeon[adjacentY][adjacentX].doorOrientation = mainDoorOrientation;
      pairedDoorPlaced = true;
      if (ports.world.dungeon[adjacentY]?.[adjacentX + 1])
        ports.world.dungeon[adjacentY][adjacentX + 1].墙壁.左 = false;
      if (ports.world.dungeon[adjacentY]?.[adjacentX - 1])
        ports.world.dungeon[adjacentY][adjacentX - 1].墙壁.右 = false;
      if (ports.world.dungeon[adjacentY + 1]?.[adjacentX])
        ports.world.dungeon[adjacentY + 1][adjacentX].墙壁.上 = false;
      if (ports.world.dungeon[adjacentY - 1]?.[adjacentX])
        ports.world.dungeon[adjacentY - 1][adjacentX].墙壁.下 = false;
    } else {
      ports.world.dungeon[y][x].配对单元格位置 = null;
      ports.console.warn(`门的配对位置 (${adjacentX}, ${adjacentY}) 不是墙壁，只放置了单个门在 (${x}, ${y})`);
    }
  } else {
    ports.world.dungeon[y][x].配对单元格位置 = null;
    ports.console.warn(`门的配对位置 (${adjacentX}, ${adjacentY}) 超出边界，只放置了单个门在 (${x}, ${y})`);
  }

  if (pairedDoorPlaced) {
    if (isVerticalDoor) {
      ports.world.dungeon[y][x].墙壁.下 = false;
      ports.world.dungeon[adjacentY][adjacentX].墙壁.上 = false;
    } else {
      ports.world.dungeon[y][x].墙壁.右 = false;
      ports.world.dungeon[adjacentY][adjacentX].墙壁.左 = false;
    }
  }

  if (targetRoom && !targetRoom.门.some((door) => door.x === x && door.y === y)) {
    targetRoom.门.push({ x, y });
    if (pairedDoorPlaced) targetRoom.门.push({ x: adjacentX, y: adjacentY });
  }
}

export function chooseOneWayDirection(ports, doorCell) {
  if (!doorCell || !doorCell.doorOrientation) {
    ports.console.error('Cannot set one-way direction: doorCell or its orientation is invalid.', doorCell);
    return null;
  }
  if (doorCell.doorOrientation === 'NS') return ports.random() < 0.5 ? 'N' : 'S';
  if (doorCell.doorOrientation === 'EW') return ports.random() < 0.5 ? 'E' : 'W';
  return null;
}
