import { publishLegacyTypeGlobalsWithRuntime } from '../application/legacy-type-globals.js';

/** compatibility/register-types: injected runtime module. */
export const id = 'compatibility/register-types';

export function install($game) {
  // Original statement 271, HTML line 9072
  $game.defineFunction('注册全局类', function 注册全局类() {
    publishLegacyTypeGlobalsWithRuntime($game);
  });
}
