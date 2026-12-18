import {
  initializeOriginalIconMapWithRuntime,
  toggleAnimationModeWithRuntime,
  toggleTextModeWithRuntime,
} from '../application/display-modes.js';

/**
 * rendering/display-modes
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'rendering/display-modes';

export function install($game) {
  // Original statement 739, HTML line 49597
  $game.addInitializer(739, function () {
    $game.initialize('图标映射_原始', initializeOriginalIconMapWithRuntime($game));
  });

  // Original statement 740, HTML line 49598
  $game.defineFunction('切换文本模式', function 切换文本模式() {
    return toggleTextModeWithRuntime($game);
  });

  // Original statement 741, HTML line 49623
  $game.addInitializer(741, function () {
    $game.initialize('切换动画', false);
  });

  // Original statement 742, HTML line 49624
  $game.defineFunction('切换动画模式', function 切换动画模式() {
    return toggleAnimationModeWithRuntime($game);
  });
}
