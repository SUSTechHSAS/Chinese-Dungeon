import { closeRecipeBookForRuntime, openRecipeBookForRuntime } from '../application/recipe-book.js';

/**
 * ui/recipe-book
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'ui/recipe-book';

export function install($game) {
  // Original statement 845, HTML line 54535
  $game.defineFunction('打开配方书', function 打开配方书(actor) {
    return openRecipeBookForRuntime($game, actor);
  });

  // Original statement 846, HTML line 54622
  $game.defineFunction('关闭配方书', function 关闭配方书(actor) {
    return closeRecipeBookForRuntime($game, actor);
  });
}
