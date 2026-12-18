import { createLocalStatusEffectType } from '../../application/player-status-effect.js';

export const id = 'entities/base/状态效果';

export function install($game) {
  // Original statement 277, HTML line 9469. Keep the save/runtime constructor API.
  $game.addInitializer(277, function () {
    $game.initialize('状态效果', createLocalStatusEffectType($game));
  });
}
