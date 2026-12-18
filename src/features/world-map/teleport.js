/** Landing may replace the actor position, floor, challenge state or callbacks. */
export function teleportFromWorldMap(ports, x, y) {
  if (ports.requestTeleport) return ports.requestTeleport(x, y);
  if (ports.state.当前查看楼层 === ports.world.当前层数) {
    if (Reflect.apply(ports.effects.getIsPositionAvailable(ports.actor), undefined, [x, y, false])) {
      ports.actor.position.x = x;
      ports.actor.position.y = y;
      Reflect.apply(ports.effects.getUpdateViewport(ports.actor), undefined, [true]);
      Reflect.apply(ports.effects.getLand(ports.actor), undefined, [x, y, x, y]);
      if (ports.survivalChallenge) {
        Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['强大的结界阻止了传送！', '错误']);
        Reflect.apply(ports.effects.getClose(ports.actor), undefined, []);
        return;
      }
      const roomId = ports.world.房间地图[ports.actor.position.y][ports.actor.position.x];
      if (roomId !== -1) {
        const room = ports.world.房间列表[roomId];
        if (room && room.类型 === '挑战房间' && room.挑战状态 && room.挑战状态.进行中)
          Reflect.apply(ports.effects.getFailChallenge(ports.actor), undefined, [room]);
      }
      Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [`已传送到 (${x}, ${y})`, '成功']);
      Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
      Reflect.apply(ports.effects.getClose(ports.actor), undefined, []);
    } else {
      Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['无法传送到该位置！', '错误']);
      Reflect.apply(ports.effects.getToggleTeleport(ports.actor), undefined, []);
    }
  } else Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['只能在当前楼层进行传送！', '错误']);
}
