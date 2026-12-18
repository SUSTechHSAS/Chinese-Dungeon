import { addDirectionControlWithRuntime } from '../../application/local-direction-buttons.js';

/** ui/input/direction-buttons: bind the four on-screen directional controls. */
export const id = 'ui/input/direction-buttons';

export function install($game) {
  // Original statement 561, HTML line 38368
  $game.addInitializer(561, function () {
    addDirectionControlWithRuntime($game, 'up');
  });

  // Original statement 562, HTML line 38369
  $game.addInitializer(562, function () {
    addDirectionControlWithRuntime($game, 'left');
  });

  // Original statement 563, HTML line 38370
  $game.addInitializer(563, function () {
    addDirectionControlWithRuntime($game, 'right');
  });

  // Original statement 564, HTML line 38371
  $game.addInitializer(564, function () {
    addDirectionControlWithRuntime($game, 'down');
  });
}
