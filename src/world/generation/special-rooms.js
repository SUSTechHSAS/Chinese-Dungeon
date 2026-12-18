import {
  connectSpecialRoomWithRuntime,
  generateSpecialRoomsWithRuntime,
  generateTreasureRingWithRuntime,
  solvePuzzleSuccessWithRuntime,
} from '../../application/special-room-generation.js';
import { addExtraCorridorsWithRuntime, generateWallsWithRuntime } from '../../application/room-network.js';
import { applyDifficultyPresetWithRuntime } from '../../application/custom-game-presets.js';
import { generateRoomRewardsWithRuntime } from '../../application/reward-generation.js';
import { restoreSurvivalChallengeAreaWithRuntime } from '../../application/survival-stone.js';

/**
 * world/generation/special-rooms
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'world/generation/special-rooms';

export function install($game) {
  // Original statement 598, HTML line 40340
  $game.defineFunction('解谜成功', function 解谜成功(房间) {
    return solvePuzzleSuccessWithRuntime($game, 房间);
  });

  // Original statement 599, HTML line 40366
  $game.addInitializer(599, function () {
    $game.initialize('推箱子任务列表', []);
  });

  // Original statement 600, HTML line 40367
  $game.defineFunction('生成特殊房间', async function 生成特殊房间(编辑器模式 = false) {
    return generateSpecialRoomsWithRuntime($game, 编辑器模式);
  });

  // Original statement 602, HTML line 40451

  // Original statement 603, HTML line 40460
  $game.defineFunction('生成寻宝戒指', function 生成寻宝戒指() {
    return generateTreasureRingWithRuntime($game);
  });

  // Original statement 604, HTML line 40471
  $game.defineFunction('连接特殊房间', function 连接特殊房间(特殊房间) {
    return connectSpecialRoomWithRuntime($game, 特殊房间);
  });

  // Original statement 605, HTML line 40505
  $game.defineFunction('生成墙壁', function 生成墙壁() {
    return generateWallsWithRuntime($game);
  });

  // Original statement 606, HTML line 40622
  $game.defineFunction('添加额外走廊', function 添加额外走廊(房间列表, 数量, 已连接房间对) {
    return addExtraCorridorsWithRuntime($game, 房间列表, 数量, 已连接房间对);
  });

  // Original statement 607, HTML line 40649
  $game.defineFunction('恢复挑战区域', function 恢复挑战区域() {
    return restoreSurvivalChallengeAreaWithRuntime($game);
  });

  // Original statement 608, HTML line 40671
  $game.defineFunction('生成奖励', function 生成奖励(房间) {
    return generateRoomRewardsWithRuntime($game, 房间);
  });

  // Original statement 609, HTML line 40782
  $game.defineFunction('应用难度预设', function 应用难度预设(预设) {
    return applyDifficultyPresetWithRuntime($game, 预设);
  });
}
