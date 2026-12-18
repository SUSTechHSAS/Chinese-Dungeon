import {
  getLocalSurroundingMonsters,
  getLocalAStarPath,
  getLocalBacktrackPath,
  getLocalBreadthFirstPath,
  getLocalLineOfSight,
  getLocalMoveDirection,
  getLocalQuickLine,
  getLocalReachableCells,
  getLocalStraightPath,
  createLocalTargetDistanceMap,
} from '../application/pathfinding.js';

/**
 * world/pathfinding
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'world/pathfinding';

export function install($game) {
  // Legacy binding name retained; arbitrary-target distance calculation belongs to world navigation.
  // Original statement 281, HTML line 9848
  $game.defineFunction('生成玩家距离图', function 生成玩家距离图(玩家X, 玩家Y) {
    return createLocalTargetDistanceMap($game, 玩家X, 玩家Y);
  });

  // Original statement 656, HTML line 43778
  $game.defineFunction('获取周围怪物', function 获取周围怪物(数量 = 1, 范围 = null, 原位置, actor) {
    return getLocalSurroundingMonsters($game, actor, 数量, 范围, 原位置);
  });

  // Original statement 657, HTML line 43867
  $game.defineFunction('获取直线路径', function 获取直线路径(startX, startY, endX, endY) {
    return getLocalStraightPath($game, startX, startY, endX, endY);
  });

  // Original statement 658, HTML line 43885
  $game.defineFunction('获取可达格子', function 获取可达格子(startX, startY, maxDistance) {
    return getLocalReachableCells($game, startX, startY, maxDistance);
  });

  // BFS U ARE MY GOD
  // Original statement 659, HTML line 43915
  $game.defineFunction(
    '广度优先搜索路径',
    function 广度优先搜索路径(
      startX,
      startY,
      endX,
      endY,
      maxSteps,
      返回路径 = false,
      不进入未知房间 = false,
      路径必须可用 = false,
      避开楼梯 = false,
    ) {
      return getLocalBreadthFirstPath(
        $game,
        startX,
        startY,
        endX,
        endY,
        maxSteps,
        返回路径,
        不进入未知房间,
        路径必须可用,
        避开楼梯,
      );
    },
  );

  // Original statement 660, HTML line 43996
  $game.defineFunction('A星寻路', function A星寻路(起始X, 起始Y, 结束X, 结束Y, 最大步数, 寻路者 = null) {
    return getLocalAStarPath($game, 起始X, 起始Y, 结束X, 结束Y, 最大步数, 寻路者);
  });

  // Original statement 661, HTML line 44070
  $game.defineFunction('从终点回溯路径', function 从终点回溯路径(前驱节点, endX, endY) {
    return getLocalBacktrackPath($game, 前驱节点, endX, endY);
  });

  // Original statement 662, HTML line 44084
  $game.defineFunction('检查视线', function 检查视线(startX, startY, endX, endY, maxSteps = Infinity) {
    return getLocalLineOfSight($game, startX, startY, endX, endY, maxSteps);
  });

  // Original statement 663, HTML line 44100
  $game.defineFunction(
    '快速直线检查',
    function 快速直线检查(startX, startY, endX, endY, maxSteps, 无视物品 = false) {
      return getLocalQuickLine($game, startX, startY, endX, endY, maxSteps, 无视物品);
    },
  );

  // Original statement 664, HTML line 44148
  $game.defineFunction('获取移动方向', function 获取移动方向(fromX, fromY, toX, toY) {
    return getLocalMoveDirection($game, fromX, fromY, toX, toY);
  });
}
