import {
  canMovePortalAdjacentWithRuntime,
  findPairedPortalWithRuntime,
  findPortalExitVectorWithRuntime,
  findPortalExitWithRuntime,
  processImmersivePortalsWithRuntime,
} from '../application/portals.js';
import {
  directionToVector,
  rotateDirection,
  rotateVector,
  rotateWallAttributes,
  vectorToAngle,
} from '../features/world/portal-navigation.js';

/** Compatibility registrations for shared portal navigation and projection. */
export const id = 'world/portals';

export function install($game) {
  // Original statement 826, HTML line 53204
  $game.defineFunction('查找配对传送门', function 查找配对传送门(源传送门) {
    return findPairedPortalWithRuntime($game, 源传送门);
  });

  // Original statement 827, HTML line 53214
  $game.defineFunction('寻找传送出口', function 寻找传送出口(传送门) {
    return findPortalExitWithRuntime($game, 传送门);
  });

  // Original statement 828, HTML line 53226
  $game.defineFunction('方向到向量', function 方向到向量(方向) {
    return directionToVector(方向);
  });

  // Original statement 829, HTML line 53234
  $game.defineFunction('向量到角度', function 向量到角度(dx, dy) {
    return vectorToAngle(dx, dy);
  });

  // Original statement 830, HTML line 53237
  $game.defineFunction('旋转方向', function 旋转方向(原始方向, 旋转角度) {
    return rotateDirection(原始方向, 旋转角度);
  });

  // Original statement 831, HTML line 53256
  $game.defineFunction('应用旋转', function 应用旋转({ dx, dy }, 旋转角度) {
    return rotateVector({ dx, dy }, 旋转角度);
  });

  // Original statement 832, HTML line 53265
  $game.defineFunction('寻找传送门出口向量', function 寻找传送门出口向量(传送门) {
    return findPortalExitVectorWithRuntime($game, 传送门);
  });

  // Original statement 833, HTML line 53281
  $game.defineFunction('旋转墙壁属性', function 旋转墙壁属性(墙壁对象, 旋转角度) {
    return rotateWallAttributes(墙壁对象, 旋转角度);
  });

  // Original statement 834, HTML line 53310
  $game.defineFunction(
    '快速检查相邻移动',
    function 快速检查相邻移动(起始X, 起始Y, 目标X, 目标Y, 无视物品 = false) {
      return canMovePortalAdjacentWithRuntime($game, 起始X, 起始Y, 目标X, 目标Y, 无视物品);
    },
  );

  // Original statement 835, HTML line 53334
  $game.defineFunction('处理沉浸式传送门', function 处理沉浸式传送门(actor) {
    return processImmersivePortalsWithRuntime($game, actor);
  });
}
