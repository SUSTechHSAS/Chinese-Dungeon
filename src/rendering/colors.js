import { blendColorsWithRuntime, hexToRgbWithRuntime, hexToRgbaWithRuntime } from '../application/colors.js';

/**
 * rendering/colors
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'rendering/colors';

export function install($game) {
  // Original statement 789, HTML line 51756
  $game.defineFunction('hexToRgba', function hexToRgba(hex, alpha) {
    return hexToRgbaWithRuntime($game, hex, alpha);
  });

  // Hex转RGB
  // Original statement 790, HTML line 51770
  $game.defineFunction('hexToRgb', function hexToRgb(hex) {
    return hexToRgbWithRuntime($game, hex);
  });

  // Original statement 791, HTML line 51778
  $game.defineFunction('blendColors', function blendColors(hexArray) {
    return blendColorsWithRuntime($game, hexArray);
  });
}
