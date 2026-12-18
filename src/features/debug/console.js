/**
 * features/debug/console
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { enableLocalDeveloperMode } from '../../application/debug-console.js';

export const id = 'features/debug/console';

export function install($game) {
  // Original statement 1066, HTML line 68093
  $game.defineFunction('db', function db() {
    return enableLocalDeveloperMode($game);
  });
}
