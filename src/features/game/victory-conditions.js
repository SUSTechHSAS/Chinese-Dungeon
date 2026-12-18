/**
 * features/game/victory-conditions
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { checkCurrentLocalVictoryConditions } from '../../application/victory-conditions.js';

export const id = 'features/game/victory-conditions';

export function install($game) {
  // Original statement 874, HTML line 55522
  $game.defineFunction('检查胜利条件', function 检查胜利条件() {
    checkCurrentLocalVictoryConditions($game);
  });
}
