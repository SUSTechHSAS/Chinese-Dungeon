import {
  checkMazeRoomConnectivityLocally,
  generateMazeExitLocally,
  generateMazeLevelForRuntime,
  generateMazeMonstersLocally,
} from '../../application/maze-levels.js';

/**
 * world/levels/maze
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'world/levels/maze';

export function install($game) {
  // Original statement 1002, HTML line 65119
  $game.defineFunction('生成迷宫怪物', function 生成迷宫怪物(actor, 数量) {
    return generateMazeMonstersLocally($game, actor, 数量);
  });

  // Original statement 1003, HTML line 65166
  $game.defineFunction('生成迷宫关卡', function 生成迷宫关卡() {
    return generateMazeLevelForRuntime($game);
  });

  // Original statement 1004, HTML line 65378
  $game.defineFunction('生成迷宫出口', function 生成迷宫出口(x, y) {
    return generateMazeExitLocally($game, x, y);
  });

  // Original statement 1005, HTML line 65409
  $game.defineFunction('检查房间连通性', function 检查房间连通性(房间) {
    return checkMazeRoomConnectivityLocally($game, 房间);
  });
}
