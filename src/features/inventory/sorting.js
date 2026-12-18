/**
 * features/inventory/sorting
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { sortInventoryCommandWithRuntime } from '../../application/player-items.js';
import { bindInventorySortingButtonWithRuntime } from '../../application/inventory-sorting-button.js';

export const id = 'features/inventory/sorting';

export function install($game) {
  // Original statement 251, HTML line 8673
  $game.addInitializer(251, function () {
    bindInventorySortingButtonWithRuntime($game);
  });

  // Original statement 252, HTML line 8680
  $game.defineFunction('整理背包', function 整理背包(无提示 = false, actor = null) {
    return sortInventoryCommandWithRuntime($game, 无提示, actor);
  });
}
