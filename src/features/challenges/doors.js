function sealDoor(ports, room, cell, readX, readY) {
  if (
    cell &&
    (cell.背景类型 === ports.data.单元格类型.门 || cell.背景类型 === ports.data.单元格类型.上锁的门)
  ) {
    room.挑战状态.原始门数据.push({
      x: readX(),
      y: readY(),
      原类型: cell.背景类型,
      原标识: cell.标识,
      原颜色索引: cell.颜色索引,
      原钥匙ID: cell.钥匙ID,
    });
    cell.背景类型 = ports.data.单元格类型.墙壁;
    cell.标识 = null;
    cell.颜色索引 = ports.data.颜色表.length;
    cell.钥匙ID = null;
    Reflect.apply(ports.effects.getResetCell(ports.actor), undefined, [readX(), readY()]);
  }
}

function challengeDoorPoints(ports, room) {
  const points = new Map();
  for (const position of room.门 || []) {
    const add = (x, y) => {
      if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) return;
      const cell = ports.world.地牢[y]?.[x];
      if (cell) points.set(`${x},${y}`, { x, y, cell });
    };
    add(position.x, position.y);
    const cell = ports.world.地牢[position.y]?.[position.x];
    if (cell?.配对单元格位置) add(cell.配对单元格位置.x, cell.配对单元格位置.y);
  }
  return [...points.values()];
}

function inwardDirection(from, to, room) {
  let dx = to.x - from.x,
    dy = to.y - from.y;
  if (!dx && !dy) {
    dx = room.x + room.w / 2 - from.x;
    dy = room.y + room.h / 2 - from.y;
  }
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'E' : 'W';
  return dy > 0 ? 'S' : 'N';
}

function challengeEntryDirection(point, pair, room) {
  const orientation = point.cell.doorOrientation ?? pair?.cell.doorOrientation,
    centerX = room.x + room.w / 2,
    centerY = room.y + room.h / 2,
    midpointX = pair ? (point.x + pair.x) / 2 : point.x,
    midpointY = pair ? (point.y + pair.y) / 2 : point.y;
  if (orientation === 'EW' && centerX !== midpointX) return centerX > midpointX ? 'E' : 'W';
  if (orientation === 'NS' && centerY !== midpointY) return centerY > midpointY ? 'S' : 'N';
  const midpoint = { x: midpointX, y: midpointY };
  return inwardDirection(midpoint, midpoint, room);
}

function saveOpenDoor(ports, room, point) {
  const { cell, x, y } = point;
  if (![ports.data.单元格类型.门, ports.data.单元格类型.上锁的门].includes(cell.背景类型)) return false;
  if (!room.挑战状态.原始门数据.some((saved) => saved.x === x && saved.y === y))
    room.挑战状态.原始门数据.push({
      x,
      y,
      原类型: cell.背景类型,
      原标识: cell.标识,
      原颜色索引: cell.颜色索引,
      原钥匙ID: cell.钥匙ID,
      原单向: cell.isOneWay === true,
      原单向方向: cell.oneWayAllowedDirection ?? null,
      原挑战单向门: cell.isChallengeOneWay === true,
    });
  cell.背景类型 = ports.data.单元格类型.门;
  cell.isOneWay = true;
  cell.isChallengeOneWay = true;
  const door = ports.world.门实例列表?.get?.(cell.标识);
  if (door) {
    door.类型 = '门';
    door.是否上锁 = false;
  }
  return true;
}

/** Keep the entrance open for support, but prevent a participant from abandoning the arena. */
export function openRoomChallengeDoorsOneWay(ports, room) {
  const points = challengeDoorPoints(ports, room),
    byKey = new Map(points.map((point) => [`${point.x},${point.y}`, point])),
    handled = new Set();
  for (const point of points) {
    if (handled.has(`${point.x},${point.y}`)) continue;
    const pair = point.cell.配对单元格位置 && byKey.get(
      `${point.cell.配对单元格位置.x},${point.cell.配对单元格位置.y}`,
    );
    const pairKey = pair && `${pair.x},${pair.y}`;
    const direction = challengeEntryDirection(point, pair, room);

    const opened = saveOpenDoor(ports, room, point);
    if (pair) {
      const pairOpened = saveOpenDoor(ports, room, pair);
      if (opened) point.cell.oneWayAllowedDirection = direction;
      if (pairOpened) pair.cell.oneWayAllowedDirection = direction;
      handled.add(pairKey);
    } else if (opened) point.cell.oneWayAllowedDirection = direction;
    handled.add(`${point.x},${point.y}`);
  }
}

export function sealRoomChallengeDoors(ports, room) {
  room.门.forEach((position) => {
    const cell = ports.world.地牢[position.y]?.[position.x];
    // Main coordinates are read again at capture/reset; the paired coordinates
    // below are captured once before selecting their cell. They are not aliases.
    sealDoor(
      ports,
      room,
      cell,
      () => position.x,
      () => position.y,
    );
    if (cell && cell.配对单元格位置) {
      const x = cell.配对单元格位置.x;
      const y = cell.配对单元格位置.y;
      const paired = ports.world.地牢[y]?.[x];
      sealDoor(
        ports,
        room,
        paired,
        () => x,
        () => y,
      );
    }
  });
}

function restoreRegisteredDoor(ports, saved, locked) {
  const door = ports.world.门实例列表.get(saved.原标识);
  if (door) {
    door.类型 = locked ? '上锁的门' : '门';
    door.是否上锁 = locked;
  }
}

export function restoreRoomChallengeDoors(ports, room) {
  room.挑战状态.原始门数据.forEach((saved) => {
    const cell = ports.world.地牢[saved.y]?.[saved.x];
    if (cell) {
      cell.背景类型 = saved.原类型;
      cell.标识 = saved.原标识;
      cell.颜色索引 = saved.原颜色索引;
      cell.钥匙ID = saved.原钥匙ID;
      if (Object.hasOwn(saved, '原单向')) {
        cell.isOneWay = saved.原单向 === true;
        cell.oneWayAllowedDirection = saved.原单向方向 ?? null;
        cell.isChallengeOneWay = saved.原挑战单向门 === true;
      }
      if (saved.原类型 === ports.data.单元格类型.上锁的门 && saved.原标识) {
        restoreRegisteredDoor(ports, saved, true);
      } else if (saved.原类型 === ports.data.单元格类型.门 && saved.原标识) {
        restoreRegisteredDoor(ports, saved, false);
      }
    }
  });
}
