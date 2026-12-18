import { checkLocalPlayerMove } from '../../application/player-navigation.js';
/**
 * features/player/collision
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/player/collision';

export function install($game) {
  // Original statement 685, HTML line 45908
  $game.defineFunction(
    '检查移动可行性',
    function 检查移动可行性(fromX, fromY, toX, toY, 未解锁房间视作障碍 = false, 无视物品 = false) {
      return checkLocalPlayerMove($game, fromX, fromY, toX, toY, 未解锁房间视作障碍, 无视物品);
    },
  );
}
