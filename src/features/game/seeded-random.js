/**
 * features/game/seeded-random
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { initializeRandomForRuntime } from '../../application/seeded-random.js';

export const id = 'features/game/seeded-random';

export function install($game) {
  // Original statement 1024, HTML line 66553
  $game.defineFunction('初始化随机数生成器', function 初始化随机数生成器(种子) {
    return initializeRandomForRuntime($game, 种子);
  });
}
