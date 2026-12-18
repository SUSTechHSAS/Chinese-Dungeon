import { initializeCanvasWithRuntime } from '../application/canvas-setup.js';

/**
 * rendering/viewport-setup
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'rendering/viewport-setup';

export function install($game) {
  // Original statement 567, HTML line 38399
  $game.defineFunction('初始化canvas', function 初始化canvas() {
    return initializeCanvasWithRuntime($game);
  });
}
