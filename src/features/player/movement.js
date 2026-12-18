import { getLocalMovementSteps, moveLocalPlayer } from '../../application/player-movement.js';

/** Compatibility registration; actor rules and local presentation have separate owners. */
export const id = 'features/player/movement';

export function install($game) {
  // Original statement 682, HTML line 45467
  $game.defineFunction('获取实际移动步数', function 获取实际移动步数() {
    return getLocalMovementSteps($game);
  });

  // Original statement 683, HTML line 45494. No await: retain the original async boundary.
  $game.defineFunction(
    '移动玩家',
    async function 移动玩家(dx, dy, 冷却 = false, 剩余步数 = 1, options = undefined) {
      return moveLocalPlayer($game, dx, dy, 冷却, 剩余步数, options);
    },
  );
}
