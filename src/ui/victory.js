/**
 * ui/victory
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { showVictoryForRuntime } from '../application/victory.js';

export const id = 'ui/victory';

export function install($game) {
  // Original statement 910, HTML line 56503
  $game.defineFunction('显示胜利界面', function 显示胜利界面() {
    showVictoryForRuntime($game);
  });
}
