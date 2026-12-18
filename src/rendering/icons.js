import {
  checkCdnAvailabilityWithRuntime,
  drawIconWithRuntime,
  fetchAndCacheEmojiWithRuntime,
  getIconCharWithRuntime,
  getIconHTMLWithRuntime,
} from '../application/icons.js';

/**
 * rendering/icons
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'rendering/icons';

export function install($game) {
  // Original statement 253, HTML line 8730
  $game.addInitializer(253, function () {
    $game.initialize('emojiImageCache', new Map());
  });

  // Original statement 254, HTML line 8731
  $game.addInitializer(254, function () {
    $game.initialize('emojiCdnCheckInProgress', false);
  });

  // Original statement 255, HTML line 8733
  $game.defineFunction('checkCdnAvailability', async function checkCdnAvailability() {
    return checkCdnAvailabilityWithRuntime($game);
  });

  // Original statement 256, HTML line 8760
  $game.defineFunction('getIconChar', function getIconChar(key) {
    return getIconCharWithRuntime($game, key);
  });

  // Original statement 257, HTML line 8766
  $game.defineFunction('getIconHTML', function getIconHTML(key) {
    return getIconHTMLWithRuntime($game, key);
  });

  // Original statement 258, HTML line 8788
  $game.defineFunction('fetchAndCacheEmoji', async function fetchAndCacheEmoji(url, iconChar) {
    return fetchAndCacheEmojiWithRuntime($game, url, iconChar);
  });

  // Original statement 259, HTML line 8808
  $game.defineFunction('drawIcon', function drawIcon(ctx, key, screenX, screenY, size, color) {
    return drawIconWithRuntime($game, ctx, key, screenX, screenY, size, color);
  });
}
