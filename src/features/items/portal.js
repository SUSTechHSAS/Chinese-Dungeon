function invoke(capability, args) {
  return Reflect.apply(capability, undefined, args);
}

export function enterPortal(actor, portal, entering, ports) {
  'use strict';
  if (entering !== '玩家') return false;

  const data = portal.自定义数据;
  const isRandom = data.get('是否随机');
  let targetX = data.get('目标X');
  let targetY = data.get('目标Y');

  if (isRandom) {
    const availablePositions = [];
    for (let y = 0; y < ports.world.dungeonSize; y++) {
      for (let x = 0; x < ports.world.dungeonSize; x++) {
        if (invoke(ports.placement.isAvailable, [x, y, false])) availablePositions.push({ x, y });
      }
    }
    if (availablePositions.length > 0) {
      const position =
        availablePositions[Math.floor(invoke(ports.game.random, []) * availablePositions.length)];
      targetX = position.x;
      targetY = position.y;
    } else {
      invoke(ports.effects.notify, ['没有可用的传送目标位置！', '错误']);
      return false;
    }
  } else if (targetX === null || targetY === null) {
    invoke(ports.effects.notify, ['传送门目标未设置！', '错误']);
    return false;
  }

  if (invoke(ports.placement.isAvailable, [targetX, targetY, false])) {
    if (ports.world.survivalChallenge) {
      invoke(ports.effects.notify, ['强大的结界阻止了空间传送！', '错误']);
      return false;
    }
    invoke(ports.platform.setTimeout, [
      () => {
        if (ports.world.survivalChallenge ||
            (ports.beforeTeleport && ports.beforeTeleport(actor, targetX, targetY) !== true)) {
          invoke(ports.effects.notify, ['传送已取消，目标位置或状态已变化。', '警告']);
          return;
        }
        const oldX = actor.position.x;
        const oldY = actor.position.y;
        const origin = ports.world.roomMap[oldY]?.[oldX];
        actor.position.x = parseInt(targetX);
        actor.position.y = parseInt(targetY);
        if (origin !== -1 && origin != null && ports.world.roomMap[actor.position.y]?.[actor.position.x] !== origin) {
          const room = ports.world.rooms.find((entry) => entry.id === origin);
          if (room?.类型 === '挑战房间' && room.挑战状态?.进行中)
            invoke(ports.effects.failChallenge, [room]);
        }
        invoke(ports.effects.notify, ['你穿过了传送门...', '成功']);
        invoke(ports.effects.handleLanding, [oldX, oldY, actor.position.x, actor.position.y, actor]);
        invoke(ports.effects.updateViewport, []);
      },
      400,
    ]);
  } else {
    invoke(ports.effects.notify, ['传送目标位置被阻挡！', '错误']);
  }

  return false;
}
