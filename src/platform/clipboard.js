import { copyTextToClipboardWithRuntime } from '../application/clipboard.js';

/**
 * platform/clipboard
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'platform/clipboard';

export function install($game) {
  // Original statement 813, HTML line 52669
  $game.defineFunction('CopyTextToClipboard', function CopyTextToClipboard(val) {
    return copyTextToClipboardWithRuntime($game, val);
  });
}
