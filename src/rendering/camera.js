import { updateViewportWithRuntime } from '../application/camera.js';

/** rendering/camera: retain the public camera binding as a thin compatibility entry. */
export const id = 'rendering/camera';

export function install($game) {
  // Original statement 825, HTML line 53151
  $game.defineFunction('更新视口', function 更新视口(直接更新 = false, x, y) {
    return updateViewportWithRuntime($game, 直接更新, x, y);
  });
}
