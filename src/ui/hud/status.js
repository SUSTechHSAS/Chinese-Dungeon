/** ui/hud/status: registrations grouped by their actual responsibility. */
import {
  createHudTextElementWithRuntime,
  getHudKillCountContentWithRuntime,
} from '../../application/hud-components.js';

export const id = 'ui/hud/status';

export function install($game) {
  // Original statement 534, HTML line 37741
  $game.addInitializer(534, function () {
    $game.initialize('怪物追踪提示', createHudTextElementWithRuntime($game, '追踪怪物：0'));
  });

  // Original statement 535, HTML line 37744
  $game.addInitializer(535, function () {
    $game.initialize(
      '击杀提示',
      createHudTextElementWithRuntime($game, getHudKillCountContentWithRuntime($game)),
    );
  });
}
