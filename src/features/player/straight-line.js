import { checkStraightLineMovementForRuntime } from '../../application/player-straight-line.js';

/**
 * features/player/straight-line
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/player/straight-line';

export function install($game) {
  // Original statement 848, HTML line 54660
  $game.defineFunction(
    '检查直线移动可行性',
    function 检查直线移动可行性(fromX, fromY, toX, toY, 未解锁房间视作障碍 = false) {
      return checkStraightLineMovementForRuntime($game, fromX, fromY, toX, toY, 未解锁房间视作障碍);
    },
  );
}
