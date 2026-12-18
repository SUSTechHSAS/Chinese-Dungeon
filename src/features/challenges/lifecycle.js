import {
  openRoomChallengeDoorsOneWay,
  sealRoomChallengeDoors,
  restoreRoomChallengeDoors,
} from './doors.js';

export function startRoomChallenge(ports, room) {
  if (!room || room.类型 !== '挑战房间' || !room.挑战状态 || room.挑战状态.进行中 || room.挑战状态.已完成)
    return;
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
    ports.isNetwork?.() === true
      ? `挑战开始于房间 ${room.id}！入口保持单向开放，队友可进入支援。`
      : `挑战开始于房间 ${room.id}！门已封锁！`,
    '警告',
    true,
    3000,
  ]);
  room.挑战状态.进行中 = true;
  room.挑战状态.当前波次 = 0;
  room.挑战状态.波次内怪物 = [];
  room.挑战状态.原始门数据 = [];
  if (ports.settings.极限模式) room.挑战状态.总波次 = Math.max(1, Math.floor(room.挑战状态.总波次 / 2));
  if (ports.isNetwork?.() === true) openRoomChallengeDoorsOneWay(ports, room);
  else sealRoomChallengeDoors(ports, room);
  Reflect.apply(ports.effects.getGenerateWalls(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getNextWave(ports.actor), undefined, [room]);
}

export function nextRoomChallengeWave(ports, room) {
  if (!room.挑战状态.进行中) return;
  room.挑战状态.当前波次++;
  if (room.挑战状态.当前波次 > room.挑战状态.总波次) {
    Reflect.apply(ports.effects.getComplete(ports.actor), undefined, [room]);
    return;
  }
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
    `房间 ${room.id}：第 ${room.挑战状态.当前波次} 波！`,
    '警告',
    true,
    2000,
  ]);
  room.挑战状态.波次当前回合数 = room.挑战状态.波次最大回合数;
  const count =
    1 +
    Math.floor((room.挑战状态?.挑战怪物层级 ?? ports.world.当前层数) / 3) +
    Math.floor(room.挑战状态.当前波次 / 2);
  Reflect.apply(ports.effects.getSpawn(ports.actor), undefined, [room, count]);
  Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
}

function finishRoomChallengeState(ports, room) {
  room.挑战状态.进行中 = false;
  room.挑战状态.已完成 = true;
  restoreRoomChallengeDoors(ports, room);
  Reflect.apply(ports.effects.getGenerateWalls(ports.actor), undefined, []);
}

export function completeRoomChallenge(ports, room) {
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
    `房间 ${room.id} 挑战成功！门已开启。`,
    '成功',
    true,
    3000,
  ]);
  finishRoomChallengeState(ports, room);
  Reflect.apply(ports.effects.getRewards(ports.actor), undefined, [room]);
  Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
}

export function failRoomChallenge(ports, room) {
  if (!room || room.类型 !== '挑战房间' || !room.挑战状态 || !room.挑战状态.进行中) return;
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
    `由于你的离开，房间 ${room.id} 的挑战失败了！`,
    '错误',
    true,
    3000,
  ]);
  finishRoomChallengeState(ports, room);
  Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
}
