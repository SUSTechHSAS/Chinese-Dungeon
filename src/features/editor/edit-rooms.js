/** Missing map cells are not overlaps; bounds errors, if any, remain a registration concern. */
export function isEditorRoomAreaFree({ left, top, width, height }, ports) {
  for (let y = top; y < top + height; y++) {
    for (let x = left; x < left + width; x++) {
      if (ports.world.房间地图[y]?.[x] !== -1 && ports.world.房间地图[y]?.[x] !== undefined) return false;
    }
  }
  return true;
}

function nextEditorRoomId(ports) {
  // Preserve the initial read as well as the live length reads inside the legacy collision test.
  let id = ports.world.房间列表.length;
  let offset = 0;
  while (ports.world.房间列表.some((room) => room.id == ports.world.房间列表.length + offset)) offset++;
  id = ports.world.房间列表.length + offset;
  return id;
}

export function registerEditorRoom(room, { left, top, width, height }, id, ports) {
  for (let y = top; y < top + height; y++) {
    for (let x = left; x < left + width; x++) {
      ports.world.地牢[y][x].背景类型 = ports.data.单元格类型.房间;
      ports.world.房间地图[y][x] = id;
    }
  }
  ports.world.房间列表[id] = room;
}

function roomEdgeCells({ left, top, width, height }) {
  const edges = [];
  for (let y = top; y < top + height; y++) {
    for (let x = left; x < left + width; x++) {
      if (x === left || x === left + width - 1 || y === top || y === top + height - 1) edges.push({ x, y });
    }
  }
  return edges;
}

/** Creation adopts neighboring doors without rewriting their type or removing old room links. */
export function associateEditorRoomDoor(room, cell, x, y, ports) {
  if (
    !cell ||
    !(cell.背景类型 === ports.data.单元格类型.门 || cell.背景类型 === ports.data.单元格类型.上锁的门)
  )
    return;
  const door = ports.world.门实例列表.get(cell.标识);
  if (!door) return;
  door.房间ID = room.id;
  if (!room.门.some((position) => position.x === x && position.y === y)) room.门.push({ x, y });
  const locked = ports.world.上锁房间列表.some((other) => other.id === room.id);
  const color = locked
    ? ports.world.上锁房间列表.find((other) => other.id === room.id).颜色索引
    : ports.data.颜色表.length;
  cell.背景类型 = locked ? ports.data.单元格类型.上锁的门 : ports.data.单元格类型.门;
  door.是否上锁 = locked;
  cell.颜色索引 = color;
}

export function associateEditorRoomDoors(room, bounds, ports) {
  for (const position of roomEdgeCells(bounds)) {
    const directions = [
      { dx: 0, dy: -1 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 1, dy: 0 },
    ];
    for (const direction of directions) {
      const x = position.x + direction.dx;
      const y = position.y + direction.dy;
      if (x < 0 || x >= ports.world.地牢大小 || y < 0 || y >= ports.world.地牢大小) continue;
      const cell = ports.world.地牢[y][x];
      associateEditorRoomDoor(room, cell, x, y, ports);
    }
  }
}

export function createEditorRoom(startX, startY, endX, endY, ports) {
  const bounds = {
    left: Math.min(startX, endX),
    top: Math.min(startY, endY),
    width: Math.abs(startX - endX) + 1,
    height: Math.abs(startY - endY) + 1,
  };
  if (!isEditorRoomAreaFree(bounds, ports)) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
      '无法创建房间，与其他房间重叠！',
      '错误',
    ]);
    return;
  }
  const id = nextEditorRoomId(ports);
  const room = {
    x: bounds.left,
    y: bounds.top,
    w: bounds.width,
    h: bounds.height,
    id,
    名称: `房间_${id}`,
    类型: '房间',
    已探索: false,
    门: [],
  };
  registerEditorRoom(room, bounds, id, ports);
  associateEditorRoomDoors(room, bounds, ports);
  Reflect.apply(ports.effects.getGenerateWalls(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getOpenProperties(ports.actor), undefined, [room, bounds.left, bounds.top]);
}
