function requireActor(actor, ports) {
  if (!actor || typeof ports?.assertActor !== 'function')
    throw new TypeError('Chess piece use requires an explicit actor');
  ports.assertActor(actor);
}

function consumePlacedPiece(actor, item, ports) {
  item.堆叠数量 -= 1;
  if (item.堆叠数量 <= 0) {
    if (item.已装备) {
      ports.equipment.remove(actor, item.装备槽位);
      item.已装备 = false;
      item.装备槽位 = null;
      ports.equipment.refresh(actor);
    }
    ports.inventory.remove(actor, item.唯一标识);
    ports.inventory.refresh(actor);
    return;
  }

  ports.inventory.refresh(actor);
  ports.equipment.refresh(actor);
}

/** Place one piece on the current actor's chess room and preserve legacy settlement order. */
export function useChessPiece(actor, item, ports) {
  requireActor(actor, ports);
  if (item.堆叠数量 <= 0) return false;

  const roomId = ports.world.roomMap[actor.position.y][actor.position.x];
  const room = ports.world.rooms[roomId];
  if (room?.类型 !== '隐藏解谜棋盘') {
    ports.notifications.notify(actor, '只能在解谜棋盘上落子', '错误');
    return false;
  }

  const placed = ports.placement.placePlayerItem(actor, item, false);
  if (placed.x === null) {
    ports.notifications.notify(actor, '无法在此处落子', '错误');
    return false;
  }

  ports.chess.checkSuccess(actor, room.棋子数量);
  ports.notifications.notify(actor, '落子成功', '成功');
  consumePlacedPiece(actor, item, ports);
  return true;
}

/** Preserve the non-player/editor branch, which never consumes or touches player state. */
export function useChessPieceWithoutPlayer(item, playerUse, x0 = 0, y0 = 0) {
  if (item.堆叠数量 <= 0) return false;
  if (!playerUse) return true;
  throw new TypeError('Chess piece player use requires an explicit actor');
}
