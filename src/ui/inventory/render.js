import { renderInventoryForRuntime, renderLocalInventory } from '../../application/inventory-render.js';

/**
 * ui/inventory/render
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'ui/inventory/render';

export function install($game) {
  // Original statement 756, HTML line 50064
  $game.defineFunction('更新背包显示', function 更新背包显示(actor = undefined) {
    if (actor === undefined) return renderLocalInventory($game);
    return renderInventoryForRuntime($game, actor);
  });
}
