import { burnLocalPlayerWoodenScrolls } from '../application/player-scroll-burning.js';

/**
 * world/scroll-burning
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'world/scroll-burning';

export function install($game) {
  // Original statement 1022, HTML line 66467
  $game.defineFunction('处理燃烧木质卷轴', function 处理燃烧木质卷轴() {
    return burnLocalPlayerWoodenScrolls($game);
  });
}
