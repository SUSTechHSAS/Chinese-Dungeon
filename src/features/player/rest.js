import { waitForPlayerWithRuntime } from '../../application/player-wait.js';
import { startCurrentLocalPlayerRest, stopCurrentLocalPlayerRest } from '../../application/player-rest.js';

/**
 * features/player/rest
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/player/rest';

export function install($game) {
  // Original statement 248, HTML line 8627
  $game.defineFunction('玩家等待', function 玩家等待(是否由休息调用 = false, actor = undefined) {
    return waitForPlayerWithRuntime($game, 是否由休息调用, actor);
  });

  // Original statement 249, HTML line 8640
  $game.defineFunction('开始休息', function 开始休息() {
    return startCurrentLocalPlayerRest($game);
  });

  // Original statement 250, HTML line 8666
  $game.defineFunction('停止休息', function 停止休息() {
    return stopCurrentLocalPlayerRest($game);
  });
}
