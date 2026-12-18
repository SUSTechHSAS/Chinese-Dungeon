import { deepCompareValues } from '../features/game/deep-comparison.js';

/** application/deep-comparison: preserve the public recursive rule lookup. */
export const id = 'application/deep-comparison';

export function install($game) {
  $game.defineFunction('深度比较', function 深度比较(a, b) {
    return deepCompareValues(a, b, {
      getRecursiveCompare: () => $game.rules.input.深度比较,
    });
  });
}
