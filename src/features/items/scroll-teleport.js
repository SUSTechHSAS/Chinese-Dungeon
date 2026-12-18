import { isScrollMuted } from './scroll-lifecycle.js';

function teleportInCave(actor, { world, effects, check, canTeleportTo }, consume) {
  const unseen = [];
  for (let y = 0; y < world.size; y++) {
    for (let x = 0; x < world.size; x++) {
      if (
        world.dungeon[y][x].背景类型 === world.cellTypes.走廊 &&
        (x !== actor.position.x || y !== actor.position.y) &&
        !actor.revealedCells.has(`${x},${y}`) &&
        (!canTeleportTo || canTeleportTo(x, y))
      )
        unseen.push({ x, y });
    }
  }
  if (unseen.length > 0) {
    if (!consume()) return false;
    const target = unseen[Math.floor(effects.getRandom(actor).call(void 0) * unseen.length)];
    check?.();
    actor.position.x = target.x;
    actor.position.y = target.y;
    return '你被传送到了一个未知的洞穴深处...';
  }
  effects.getNotify(actor).call(void 0, '没有可传送的未探索区域了。', '信息');
  return false;
}

function teleportToRoom(actor, { world, effects, check, roomDestination, onUnlockDoor }, consume) {
  const unseen = world.rooms.filter(
    (room) =>
      room.id !== world.roomMap[actor.position.y][actor.position.x] && !actor.visitedRooms.has(room.id),
  );
  let target;
  if (unseen.length > 0) target = unseen[Math.floor(effects.getRandom(actor).call(void 0) * unseen.length)];
  else {
    const available = world.rooms.filter(
      (room) => room.id !== world.roomMap[actor.position.y][actor.position.x],
    );
    if (available.length > 0) {
      target = available[Math.floor(effects.getRandom(actor).call(void 0) * available.length)];
    } else {
      effects.getNotify(actor).call(void 0, '没有可传送的房间。', '错误');
      return false;
    }
  }
  const destination = roomDestination?.(target);
  if (roomDestination && !destination) return false;
  if (!consume()) return false;
  if (!unseen.length)
    effects.getNotify(actor).call(void 0, '没有可传送的未访问房间，随机传送。', '警告');
  world.doors.forEach((door) => {
    if (door.房间ID === target.id) {
      check?.();
      world.dungeon[door.所在位置.y][door.所在位置.x].背景类型 = world.cellTypes.门;
      if (world.dungeon[door.所在位置.y][door.所在位置.x].配对单元格位置) {
        const pair = world.dungeon[door.所在位置.y][door.所在位置.x].配对单元格位置;
        check?.();
        world.dungeon[pair.y][pair.x].背景类型 = world.cellTypes.门;
      }
      onUnlockDoor?.(door);
    }
  });
  if (destination) {
    check?.();
    actor.position.x = destination.x;
    actor.position.y = destination.y;
  } else {
    actor.position.x = target.x + Math.floor(target.w / 2);
    actor.position.y = target.y + Math.floor(target.h / 2);
  }
  check?.();
  actor.visitedRooms.add(target.id);
  return `一阵风刮来，被传送到了 ${target.id} 号房间`;
}

export function useTeleportScroll(actor, item, ports) {
  const { world, effects } = ports;
  // Refusals come before payment and before abandoning a running challenge room: v1535 spent the
  // energy (and failed the challenge) and then refused (bugfix audit refuse-before-paying).
  if (isScrollMuted(actor, item, effects)) return 0;
  if (world.survivalChallenge) {
    effects.getNotify(actor).call(void 0, '强大的结界阻止了空间传送！', '错误');
    return false;
  }
  if (world.floor % 5 === 0 && world.floor > 0) {
    effects.getNotify(actor).call(void 0, '当前地牢无法使用跃迁卷轴', '错误');
    return false;
  }
  const currentRoomId = world.roomMap[actor.position.y][actor.position.x];
  const consume = () => Reflect.apply(effects.getConsume(actor, item), item, []);
  const teleport = world.generation === 'cave' ? teleportInCave : teleportToRoom;
  const message = teleport(actor, ports, consume);
  if (!message) return false;
  if (currentRoomId !== -1 && world.roomMap[actor.position.y]?.[actor.position.x] !== currentRoomId) {
    const room = world.rooms.find((entry) => entry.id == currentRoomId);
    if (room && room.类型 === '挑战房间' && room.挑战状态 && room.挑战状态.进行中)
      effects.getFailChallenge(actor).call(void 0, room);
  }
  effects.getNotify(actor).call(void 0, message, '成功');
  effects.getUpdateViewport(actor).call(void 0);
  effects.getRender(actor).call(void 0);
  actor.activeScrolls.delete(item);
  return true;
}
