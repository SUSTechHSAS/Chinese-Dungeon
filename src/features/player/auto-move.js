import {
  startCurrentLocalPlayerAutoMove,
  stopCurrentLocalPlayerAutoMove,
} from '../../application/player-auto-move.js';

/** Keep the legacy rule names as local compatibility bindings. */
export const id = 'features/player/auto-move';

export function install($game) {
  // Original statement 843, HTML line 54478
  $game.defineFunction('停止自动移动', function 停止自动移动() {
    return stopCurrentLocalPlayerAutoMove($game);
  });

  // Original statement 844, HTML line 54484
  $game.defineFunction('startAutoMove', async function startAutoMove() {
    return startCurrentLocalPlayerAutoMove($game);
  });
}
