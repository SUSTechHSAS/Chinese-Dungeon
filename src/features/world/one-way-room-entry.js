export function processOneWayRoomEntry(oldX, oldY, x, y, ports) {
  const { world, getCellTypes, getRandomOneWayDirection } = ports;
  if (ports.isNetworkMode()) return;

  const roomId = world.roomMap[y]?.[x];
  const room = world.rooms.find((candidate) => candidate.id == roomId);
  if (roomId === -1) return;

  room?.门?.forEach((doorPosition) => {
    const doorCell = world.dungeon[doorPosition.y]?.[doorPosition.x];
    if (!doorCell || ![getCellTypes().门, getCellTypes().上锁的门].includes(doorCell.背景类型)) {
      return;
    }

    const pairedPosition = doorCell.配对单元格位置;
    const pairedCell = pairedPosition ? world.dungeon[pairedPosition.y]?.[pairedPosition.x] : null;
    const isEntrance = room?.首次进入的门坐标系统?.some(
      (position) => position.x === doorPosition.x && position.y === doorPosition.y,
    );

    if (isEntrance) {
      doorCell.isOneWay = false;
      doorCell.oneWayAllowedDirection = null;
      if (pairedCell) {
        pairedCell.isOneWay = false;
        pairedCell.oneWayAllowedDirection = null;
      }
    }
  });

  if (oldX !== undefined && world.roomMap[oldY]?.[oldX] === roomId) return;
  if (!room || room.类型 !== '单向房间') return;

  if (!room.首次进入的门坐标系统) {
    room.首次进入的门坐标系统 = [];
    let minimumDistance = Infinity;
    let nearestDoor = null;

    for (const doorPosition of room.门) {
      const distance = Math.abs(x - doorPosition.x) + Math.abs(y - doorPosition.y);
      if (distance < minimumDistance) {
        minimumDistance = distance;
        nearestDoor = doorPosition;
      }
    }

    if (nearestDoor) {
      const entranceCell = world.dungeon[nearestDoor.y]?.[nearestDoor.x];
      if (entranceCell) {
        room.首次进入的门坐标系统.push({ x: nearestDoor.x, y: nearestDoor.y });
        if (entranceCell.配对单元格位置) {
          room.首次进入的门坐标系统.push({ ...entranceCell.配对单元格位置 });
        }
      }
    }
  }

  room.门.forEach((doorPosition) => {
    const doorCell = world.dungeon[doorPosition.y]?.[doorPosition.x];
    if (!doorCell || ![getCellTypes().门, getCellTypes().上锁的门].includes(doorCell.背景类型)) {
      return;
    }

    const pairedPosition = doorCell.配对单元格位置;
    const pairedCell = pairedPosition ? world.dungeon[pairedPosition.y]?.[pairedPosition.x] : null;
    const isEntrance = room.首次进入的门坐标系统.some(
      (position) => position.x === doorPosition.x && position.y === doorPosition.y,
    );

    if (!isEntrance) {
      doorCell.isOneWay = true;
      doorCell.oneWayAllowedDirection = getRandomOneWayDirection().call(void 0, doorCell);
      if (pairedCell) {
        pairedCell.oneWayAllowedDirection = doorCell.oneWayAllowedDirection;
      }
    }
  });
}
