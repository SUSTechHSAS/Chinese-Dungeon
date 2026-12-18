/**
 * ui/victory-conditions
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { updateLocalVictoryConditionDisplay } from '../application/victory-condition-display.js';

export const id = 'ui/victory-conditions';

export function install($game) {
  // Original statement 966, HTML line 58815
  $game.defineFunction('更新胜利条件显示', function 更新胜利条件显示(actor) {
    return updateLocalVictoryConditionDisplay($game, actor);
  });
}
