import {
  checkSokobanPuzzleCompleteWithRuntime,
  generateSokobanPuzzleWithRuntime,
  resolveSokobanPuzzleWithRuntime,
} from '../../application/sokoban-workflow.js';

/**
 * world/puzzles/sokoban
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'world/puzzles/sokoban';

export function install($game) {
  // Original statement 587, HTML line 39718
  $game.addInitializer(587, function () {
    $game.initialize('瓦片类型', {
      目标点: 0,
      箱子: 1,
      位于目标点上的箱子: 2,
      角色: 3,
      位于目标点上的角色: 4,
      墙壁: 5,
      地板: 6,
    });
  });

  // Original statement 588, HTML line 39728
  $game.addInitializer(588, function () {
    $game.initialize('方向', {
      上: 0,
      下: 1,
      左: 2,
      右: 3,
    });
  });

  // Original statement 595, HTML line 40188
  $game.defineFunction('生成推箱子谜题', async function 生成推箱子谜题(目标房间, 编辑器模式 = false) {
    return generateSokobanPuzzleWithRuntime($game, 目标房间, 编辑器模式);
  });

  // Original statement 596, HTML line 40272
  $game.defineFunction('检查推箱子解谜完成', function 检查推箱子解谜完成(房间标识) {
    return checkSokobanPuzzleCompleteWithRuntime($game, 房间标识);
  });

  // Original statement 597, HTML line 40313
  $game.defineFunction('解谜成功_推箱子', function 解谜成功_推箱子(房间) {
    return resolveSokobanPuzzleWithRuntime($game, 房间);
  });
}
