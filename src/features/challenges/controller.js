import { getLocalRoomChallengePorts } from '../../application/room-challenges.js';
import {
  startRoomChallenge,
  nextRoomChallengeWave,
  completeRoomChallenge,
  failRoomChallenge,
} from './lifecycle.js';
import { spawnRoomChallengeMonsters } from './spawn.js';
/**
 * features/challenges/controller
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/challenges/controller';

export function install($game) {
  // Original statement 670, HTML line 44640
  $game.defineFunction('开始挑战', function 开始挑战(房间实例) {
    return startRoomChallenge(getLocalRoomChallengePorts($game), 房间实例);
  });

  // Original statement 671, HTML line 44721
  $game.defineFunction('刷新挑战房间下一波', function 刷新挑战房间下一波(房间实例) {
    return nextRoomChallengeWave(getLocalRoomChallengePorts($game), 房间实例);
  });

  // Original statement 672, HTML line 44748
  $game.defineFunction('生成挑战房间怪物', function 生成挑战房间怪物(房间实例, 数量) {
    return spawnRoomChallengeMonsters(getLocalRoomChallengePorts($game), 房间实例, 数量);
  });

  // Original statement 673, HTML line 44841
  $game.defineFunction('完成挑战', function 完成挑战(房间实例) {
    return completeRoomChallenge(getLocalRoomChallengePorts($game), 房间实例);
  });

  // Original statement 674, HTML line 44887
  $game.defineFunction('处理挑战失败', function 处理挑战失败(房间实例) {
    return failRoomChallenge(getLocalRoomChallengePorts($game), 房间实例);
  });
}
