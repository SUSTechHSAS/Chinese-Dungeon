import {
  decodeWorkshopShareWithRuntime,
  encodeWorkshopShareWithRuntime,
  initializeWorkshopSharingWithRuntime,
} from '../../application/workshop-sharing.js';

/**
 * integrations/workshop/sharing
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'integrations/workshop/sharing';

export function install($game) {
  // Original statement 896, HTML line 55885
  $game.defineFunction('safeEncode', function safeEncode(str) {
    return encodeWorkshopShareWithRuntime($game, str);
  });

  // Original statement 897, HTML line 55890
  $game.defineFunction('safeDecode', function safeDecode(str) {
    return decodeWorkshopShareWithRuntime($game, str);
  });

  // Original statement 898, HTML line 55900
  $game.addInitializer(898, function () {
    initializeWorkshopSharingWithRuntime($game);
  });
}
