/** Resolve one shared warp gate for the explicitly selected actor. */
export function useWarpGate(actor, portal, { assertActor, world, data, effects }) {
  assertActor(actor);
  const targetRoom = portal.自定义数据.get('目标房间');
  if (!effects.getConfirm(actor).call(void 0, '你发现了一个折跃门，是否传送？')) return false;

  const currentRoomId = world.roomMap[actor.position.y][actor.position.x];
  if (world.survivalChallenge) {
    effects.getNotify(actor).call(void 0, '强大的结界阻止了空间传送！', '错误');
    return false;
  }

  if (targetRoom) {
    const canLand = (x, y) => {
      const cell = world.dungeon[y]?.[x];
      return cell && cell.背景类型 !== data.cellTypes.wall && !cell.关联怪物 && !cell.关联物品?.阻碍玩家 &&
        (!effects.canLand || effects.canLand(actor, x, y));
    };
    let targetX, targetY;
    let attempts = 0;
    do {
      targetX = targetRoom.x + Math.floor(effects.getRandom(actor).call(void 0) * targetRoom.w);
      targetY = targetRoom.y + Math.floor(effects.getRandom(actor).call(void 0) * targetRoom.h);
      attempts++;
    } while (!canLand(targetX, targetY) && attempts < 50);

    if (!canLand(targetX, targetY)) {
      targetX = targetRoom.x + Math.floor(targetRoom.w / 2);
      targetY = targetRoom.y + Math.floor(targetRoom.h / 2);
    }

    if (!canLand(targetX, targetY)) {
      // A crowded room can still have a free tile after all random attempts miss.
      const dungeon = world.dungeon;
      const endY = Math.min(dungeon.length, targetRoom.y + targetRoom.h);
      const endX = Math.min(dungeon.length, targetRoom.x + targetRoom.w);
      let found = false;
      for (let y = Math.max(0, targetRoom.y); y < endY && !found; y++) {
        for (let x = Math.max(0, targetRoom.x); x < endX; x++) {
          if (!canLand(x, y)) continue;
          targetX = x;
          targetY = y;
          found = true;
          break;
        }
      }
      if (!found) {
        effects.getNotify(actor).call(void 0, '折跃门没有可用的落点。', '警告');
        return false;
      }
    }
    effects.beforeMove?.(actor, targetX, targetY);

    actor.position.x = targetX;
    actor.position.y = targetY;
    const targetRoomId = world.roomMap[actor.position.y][actor.position.x];
    if (currentRoomId !== -1 && currentRoomId !== targetRoomId) {
      const currentRoom = world.rooms.find((room) => room.id === currentRoomId);
      if (currentRoom?.类型 === '挑战房间' && currentRoom.挑战状态?.进行中)
        effects.getFailChallenge(actor).call(void 0, currentRoom);
    }
    if (targetRoomId !== -1 && !world.visitedRooms.has(targetRoomId)) {
      world.moveQueue = [];
      world.isAutoMoving = false;
      world.visitedRooms.add(targetRoomId);
    }

    effects.getUpdateViewport(actor).call(void 0);
    effects.getDraw(actor).call(void 0);
    effects.getNotify(actor).call(void 0, '你被传送到了一个神秘的房间！', '成功');
    return true;
  }
  return false;
}
