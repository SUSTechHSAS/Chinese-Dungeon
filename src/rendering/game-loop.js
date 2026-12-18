import { runAnimationFrameWithRuntime } from '../application/animation-frame.js';

/**
 * rendering/game-loop
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'rendering/game-loop';

export function install($game) {
  // Original statement 836, HTML line 53453
  $game.addInitializer(836, function () {
    $game.initialize('动画帧运行过', false);
  });

  // Original statement 837, HTML line 53454
  $game.defineFunction('动画帧', function 动画帧() {
    return runAnimationFrameWithRuntime($game);
  });
}
