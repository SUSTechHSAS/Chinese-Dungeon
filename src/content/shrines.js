/**
 * content/shrines
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { createShrineEffects } from '../features/items/shrine.js';

export const id = 'content/shrines';

export function install($game) {
  // Original statement 49, HTML line 6884
  $game.addInitializer(49, function () {
    $game.initialize('神龛效果列表', createShrineEffects());
  });
}
