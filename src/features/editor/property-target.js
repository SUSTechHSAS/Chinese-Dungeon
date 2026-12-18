/** Target choice and deletion are editor operations, not entity behavior. */
export function selectPropertyTarget(source, x, y, ports) {
  const cell = ports.world.地牢[y]?.[x];
  let target,
    isRoom = false;
  const roomId = ports.world.房间地图[y]?.[x];
  const locked = ports.world.上锁房间列表.some((room) => room.id === roomId);
  if (
    ports.editor.当前选中?.名称 === '房间编辑工具' &&
    roomId !== -1 &&
    ports.world.房间列表[ports.world.房间列表.findIndex((item) => item?.id == roomId)]
  ) {
    target = ports.world.房间列表[ports.world.房间列表.findIndex((item) => item?.id == roomId)];
    isRoom = true;
  } else if (
    source.id !== undefined &&
    ports.world.房间列表[ports.world.房间列表.findIndex((item) => item?.id == source.id)] === source
  ) {
    target = source;
    isRoom = true;
  } else {
    target =
      cell.关联物品 ||
      cell.关联怪物 ||
      ([ports.data.单元格类型.门, ports.data.单元格类型.上锁的门].includes(cell.背景类型) &&
      ports.world.门实例列表.get(cell.标识)
        ? ports.world.门实例列表.get(cell.标识)
        : cell);
  }
  return { source, x, y, cell, target, isRoom, locked };
}

export function deletePropertyObject({ source, cell, x, y, ports }) {
  Reflect.apply(ports.effects.getSaveHistory(ports.actor), undefined, []);
  if (cell && (cell.关联物品 === source.关联物品 || cell.关联怪物 === source.关联怪物)) {
    Reflect.apply(ports.effects.getResetCell(ports.actor), undefined, [x, y]);
  } else if (
    source instanceof ports.types.单元格 &&
    [ports.data.单元格类型.门, ports.data.单元格类型.上锁的门].includes(source.背景类型)
  ) {
    Reflect.apply(ports.effects.getResetCell(ports.actor), undefined, [x, y]);
  } else if (
    source.id !== undefined &&
    ports.world.房间列表[ports.world.房间列表.findIndex((item) => item?.id == source.id)] === source
  ) {
    const room = ports.world.房间列表[ports.world.房间列表.findIndex((item) => item?.id == source.id)];
    for (let ry = room.y; ry < room.y + room.h; ry++)
      for (let rx = room.x; rx < room.x + room.w; rx++) ports.world.房间地图[ry][rx] = -1;
    const index = ports.world.上锁房间列表.findIndex((locked) => locked.id === room.id);
    if (index !== -1) ports.world.上锁房间列表.splice(index, 1);
    // Kept for compatibility: the normal room-editor deletion below owns actual removal.
    ports.world.房间列表.filter((item) => item !== source);
    Reflect.apply(ports.effects.getGenerateWalls(ports.actor), undefined, []);
  }
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['对象已删除', '成功']);
  Reflect.apply(ports.effects.getClose(ports.actor), undefined, []);
}

export function deletePropertyRoom({ target: room, ports }) {
  if (
    !Reflect.apply(ports.effects.getConfirm(ports.actor), undefined, [
      `确定要删除房间 "${room.名称}" 吗？此操作不可撤销。`,
    ])
  )
    return;
  Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      Reflect.apply(ports.effects.getResetCell(ports.actor), undefined, [x, y, false]);
      ports.world.房间地图[y][x] = -1;
    }
  }
  const lockedIndex = ports.world.上锁房间列表.findIndex((item) => item && item.id === room.id);
  if (lockedIndex !== -1) ports.world.上锁房间列表.splice(lockedIndex, 1);
  const roomIndex = ports.world.房间列表.findIndex((item) => item && item.id === room.id);
  if (roomIndex !== -1) ports.world.房间列表.splice(roomIndex, 1);
  Reflect.apply(ports.effects.getGenerateWalls(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [`房间 "${room.名称}" 已删除`, '成功']);
  Reflect.apply(ports.effects.getClose(ports.actor), undefined, []);
}
