import { isPlayerContext } from '../player/context.js';

/** Enter a connected hidden room and consume matching treasure rings from this actor. */
export function enterSpecialRoom(actor, x, y, ports) {
  if (!isPlayerContext(actor)) throw new TypeError('Special-room entry requires an explicit player actor');

  const roomId = ports.world.roomMap[y][x];
  if (roomId === -1) return;
  const room = ports.world.rooms.find((candidate) => candidate.id == roomId);
  if (room && !room.已连接 && room?.类型?.slice(0, 2) === '隐藏') {
    ports.effects.getConnectSpecialRoom().call(void 0, room);
    ports.effects.getGenerateWalls().call(void 0);
    const pendingRingIds = [];
    actor.inventory.forEach((item) => {
      if (
        item instanceof ports.types.getTreasureRing() &&
        item.自定义数据.get('生效层数') === ports.world.currentFloor
      ) {
        pendingRingIds.push(item.唯一标识);
      }
    });
    pendingRingIds.forEach((id) => {
      ports.effects.getDestroyItem().call(void 0, id, true, actor);
    });
    ports.effects.getDraw().call(void 0);
  }
}
