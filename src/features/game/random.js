import { generateTimeRandomNumberForRuntime } from '../../application/time-random.js';

/**
 * features/game/random
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/game/random';

export function install($game) {
  // Original statement 865, HTML line 55044
  $game.defineFunction('生成时间随机数', function 生成时间随机数(length = 16) {
    return generateTimeRandomNumberForRuntime($game, length);
  });
}
