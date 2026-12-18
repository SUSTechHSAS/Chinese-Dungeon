import { drawLocalMinimap } from '../application/minimap.js';
import { bindMinimapTouchWithRuntime } from '../application/minimap-touch.js';

/**
 * rendering/minimap
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'rendering/minimap';

export function install($game) {
  // Original statement 841, HTML line 54216
  $game.addInitializer(841, function () {
    bindMinimapTouchWithRuntime($game);
  });

  // Original statement 842, HTML line 54223
  $game.defineFunction('绘制小地图', function 绘制小地图() {
    return drawLocalMinimap($game);
  });
}
