import { drawPathForRuntime } from '../application/path-overlay.js';

/** rendering/path-overlay: registrations grouped by their actual responsibility. */
export const id = 'rendering/path-overlay';

export function install($game) {
  // Original statement 546; source retained in content-manifest.json
  $game.defineFunction('drawPath', function drawPath(path, actor = undefined) {
    return drawPathForRuntime($game, path, actor);
  });
}
