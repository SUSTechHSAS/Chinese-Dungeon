import {
  hideHudWithRuntime,
  showHudWithRuntime,
  toggleHudModeWithRuntime,
  triggerHudDisplayWithRuntime,
} from '../../application/hud-visibility.js';

/** ui/hud/visibility: HUD mode and visibility registrations. */
export const id = 'ui/hud/visibility';

export function install($game) {
  // Original statement 556, HTML line 38296
  $game.defineFunction('显示HUD', function 显示HUD() {
    return showHudWithRuntime($game);
  });

  // Original statement 557, HTML line 38309
  $game.defineFunction('隐藏HUD', function 隐藏HUD() {
    return hideHudWithRuntime($game);
  });

  // Original statement 558, HTML line 38314
  $game.defineFunction('切换HUD模式', function 切换HUD模式() {
    return toggleHudModeWithRuntime($game);
  });

  // Original statement 559, HTML line 38337
  $game.defineFunction('触发HUD显示', function 触发HUD显示() {
    return triggerHudDisplayWithRuntime($game);
  });
}
