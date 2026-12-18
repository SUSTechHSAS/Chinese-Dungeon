/**
 * ui/input/keyboard
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import {
  bindKeyboardDownWithRuntime,
  bindKeyboardUpWithRuntime,
} from '../../application/player-keyboard-controls.js';

export const id = 'ui/input/keyboard';

export function install($game) {
  // Original statement 733, HTML line 49311
  $game.addInitializer(733, function () {
    bindKeyboardDownWithRuntime($game);
  });

  // Original statement 734, HTML line 49432
  $game.addInitializer(734, function () {
    bindKeyboardUpWithRuntime($game);
  });
}
