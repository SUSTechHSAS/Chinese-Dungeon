function doorOrientationAt(ports, x, y) {
  const left =
    ports.world.地牢[y]?.[x - 1] && ports.world.地牢[y][x - 1].背景类型 !== ports.data.单元格类型.墙壁;
  const right =
    ports.world.地牢[y]?.[x + 1] && ports.world.地牢[y][x + 1].背景类型 !== ports.data.单元格类型.墙壁;
  return left && right ? 'EW' : 'NS';
}

export function updateEditorDoorOrientations(ports) {
  for (let y = 0; y < ports.world.地牢大小; y++) {
    for (let x = 0; x < ports.world.地牢大小; x++) {
      const cell = ports.world.地牢[y]?.[x];
      if (
        cell &&
        (cell.背景类型 === ports.data.单元格类型.门 || cell.背景类型 === ports.data.单元格类型.上锁的门)
      ) {
        cell.doorOrientation = doorOrientationAt(ports, x, y);
      }
    }
  }
}

export function findNearestEditorRoom(ports, x, y) {
  let nearest = null;
  let shortest = Infinity;
  ports.world.房间列表.forEach((room) => {
    if (!room) return;
    const centerX = room.x + Math.floor(room.w / 2);
    const centerY = room.y + Math.floor(room.h / 2);
    const distance = Math.abs(x - centerX) + Math.abs(y - centerY);
    if (distance < shortest) {
      shortest = distance;
      nearest = room;
    }
  });
  return nearest;
}

/** Replacement tests the already-painted background, unlike the explicit delete tool. */
function detachReplacedDoor(ports, cell, x, y) {
  if (![ports.data.单元格类型.门, ports.data.单元格类型.上锁的门].includes(cell.背景类型) || !cell.标识)
    return;
  const door = ports.world.门实例列表.get(cell.标识);
  if (!door) return;
  if (door.房间ID !== null && ports.world.房间列表[door.房间ID]) {
    const room = ports.world.房间列表[door.房间ID];
    room.门 = room.门.filter((position) => !(position.x === x && position.y === y));
  }
  const pairedPosition = cell.配对单元格位置;
  if (pairedPosition) {
    const pairedCell = ports.world.地牢[pairedPosition.y]?.[pairedPosition.x];
    if (pairedCell) {
      const pairedRoom = ports.world.房间列表[door.房间ID];
      if (pairedRoom) {
        pairedRoom.门 = pairedRoom.门.filter(
          (position) => !(position.x === pairedPosition.x && position.y === pairedPosition.y),
        );
      }
      pairedCell.背景类型 = ports.data.单元格类型.墙壁;
      pairedCell.类型 = ports.data.单元格类型.墙壁;
      pairedCell.标识 = null;
      pairedCell.钥匙ID = null;
      pairedCell.配对单元格位置 = null;
      pairedCell.doorOrientation = null;
    }
  }
  ports.world.门实例列表.delete(cell.标识);
}

function createBackgroundDoor(ports, cell, selected, x, y) {
  cell.doorOrientation = doorOrientationAt(ports, x, y);
  const room = Reflect.apply(ports.effects.getFindNearestRoom(ports.actor), undefined, [x, y]);
  const door = new ports.types.门({
    关联房间ID: room ? room.id : null,
    位置: { x, y },
  });
  if (selected.绘制类型 === ports.data.单元格类型.上锁的门) door.是否上锁 = true;
  cell.标识 = door.唯一标识;
  cell.钥匙ID = null;
  ports.world.门实例列表.set(door.唯一标识, door);
  if (room) room.门.push({ x, y });
  if (selected.绘制类型 === ports.data.单元格类型.上锁的门) cell.颜色索引 = 0;
}

export function replaceEditorBackgroundDoor(ports, cell, selected, x, y) {
  detachReplacedDoor(ports, cell, x, y);
  if (!selected.绘制环境) cell.背景类型 = selected.绘制类型;
  if (selected.绘制类型 === ports.data.单元格类型.墙壁)
    Reflect.apply(ports.effects.getResetCell(ports.actor), undefined, [cell.x, cell.y, false]);
  if (
    selected.绘制类型 === ports.data.单元格类型.门 ||
    selected.绘制类型 === ports.data.单元格类型.上锁的门
  ) {
    createBackgroundDoor(ports, cell, selected, x, y);
  } else {
    cell.标识 = null;
    cell.doorOrientation = null;
  }
}
