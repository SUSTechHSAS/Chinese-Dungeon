import { bindMultiplayerClientLoaderWithRuntime } from '../../application/network-dialog.js';

/**
 * integrations/multiplayer/client-loader
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'integrations/multiplayer/client-loader';

export function install($game) {
  // Original statement 1077, HTML line 68657
  $game.addInitializer(1077, function () {
    bindMultiplayerClientLoaderWithRuntime($game);
  });
}
