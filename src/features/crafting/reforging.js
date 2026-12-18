import { deductLocalInventoryGold } from '../../application/inventory-currency.js';
import { closeReforgeForRuntime, executeReforgeForRuntime } from '../../application/reforging.js';

/**
 * features/crafting/reforging
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/crafting/reforging';

export function install($game) {
  // Original statement 777, HTML line 51276
  $game.defineFunction('关闭重铸界面', function 关闭重铸界面(actor = null) {
    return closeReforgeForRuntime($game, actor);
  });

  // Original statement 781, HTML line 51432
  $game.defineFunction('执行重铸', function 执行重铸(actor = null) {
    return executeReforgeForRuntime($game, actor);
  });

  // Original statement 782, HTML line 51506
  $game.defineFunction('扣除金币', function 扣除金币(数量) {
    return deductLocalInventoryGold($game, 数量);
  });
}
