function invoke(capability, args) {
  return Reflect.apply(capability, undefined, args);
}

function selectTargetFloor(trap, ports) {
  const candidates = ports.world.currentFloor % 5 === 4 ? [] : [ports.world.currentFloor + 1];
  for (let index = 0; index < ports.world.currentFloor; index += 1) {
    if (ports.world.hasDungeonFloor(index)) candidates.push(index);
  }
  const selected = candidates[Math.floor(invoke(ports.game.random, []) * candidates.length)];
  trap.自定义数据.set('目标层数', selected);
}

function findRandomLegalPosition(ports) {
  const candidateRooms = ports.world.rooms.filter((room) => room.类型 === '房间');

  if (candidateRooms.length > 0) {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const room = candidateRooms[Math.floor(invoke(ports.game.random, []) * candidateRooms.length)];
      if (!room || ports.world.lockedRooms.some((locked) => locked.id === room?.id)) continue;
      const x = room.x + Math.floor(invoke(ports.game.random, []) * room.w);
      const y = room.y + Math.floor(invoke(ports.game.random, []) * room.h);
      if (ports.world.isWalkable(x, y)) return { x, y };
    }
  }

  for (let attempt = 0; attempt < 200; attempt += 1) {
    const x = Math.floor(invoke(ports.game.random, []) * ports.world.dungeonSize);
    const y = Math.floor(invoke(ports.game.random, []) * ports.world.dungeonSize);
    if (ports.world.isWalkable(x, y)) return { x, y };
  }

  return { x: ports.world.spawnPosition.x, y: ports.world.spawnPosition.y };
}

/** Traverse one wormhole trap with the triggering actor retained through both callbacks. */
export function triggerWormholeTrap(actor, trap, ports) {
  'use strict';
  invoke(ports.effects.assertActor, [actor]);
  if (ports.world.survivalChallengeActive) return false;

  if (!trap.自定义数据.has('目标层数')) selectTargetFloor(trap, ports);

  const targetFloor = trap.自定义数据.get('目标层数');
  trap.自定义数据.get('目标坐标');

  if (targetFloor === undefined) {
    invoke(ports.effects.notify, ['虫洞的目标不稳定，传送失败！', '错误']);
    trap.自定义数据.set('冷却剩余', trap.自定义数据.get('冷却回合'));
    return;
  }

  invoke(ports.effects.notify, [`你被吸入了不稳定的虫洞！即将前往第 ${targetFloor} 层...`, '警告', true]);

  const teleport = () => {
    let finalPosition = trap.自定义数据.get('目标坐标');
    if (!finalPosition) {
      finalPosition = Reflect.apply(trap.寻找随机合法坐标, trap, [targetFloor, actor]);
      trap.自定义数据.set('目标坐标', finalPosition);
    }
    actor.position.x = finalPosition.x;
    actor.position.y = finalPosition.y;
    invoke(ports.effects.updateViewport, []);
    invoke(ports.effects.render, []);
    invoke(ports.effects.handleLanding, [
      actor.position.x,
      actor.position.y,
      actor.position.x,
      actor.position.y,
    ]);
  };

  invoke(ports.platform.setTimeout, [
    () => invoke(ports.effects.switchFloor, [targetFloor, false, null, false, teleport]),
    500,
  ]);
}

export function findRandomLegalWormholePosition(actor, ports) {
  invoke(ports.effects.assertActor, [actor]);
  return findRandomLegalPosition(ports);
}
