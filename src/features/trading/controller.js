import { openAcquisitionWindowWithRuntime } from '../../application/acquisition-window.js';
import { openMerchantWindowWithRuntime } from '../../application/merchant-window.js';
import { attemptMerchantPurchaseWithRuntime } from '../../application/purchase-entry.js';
import { attemptAcquisitionSaleWithRuntime } from '../../application/acquisition-sale-entry.js';
import {
  closeCurrentLocalAcquisitionWindow,
  closeCurrentLocalMerchantWindow,
} from '../../application/trading-windows.js';

/**
 * features/trading/controller
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/trading/controller';

export function install($game) {
  // Original statement 792, HTML line 51886
  $game.defineFunction('打开收购窗口', function 打开收购窗口(npc, actor = null) {
    openAcquisitionWindowWithRuntime($game, npc, actor);
  });

  // Original statement 793, HTML line 51961
  $game.defineFunction('关闭收购窗口', function 关闭收购窗口() {
    closeCurrentLocalAcquisitionWindow($game);
  });

  // Original statement 794, HTML line 51973
  $game.defineFunction('尝试出售', function 尝试出售(物品实例, 价格, npc, actor = null) {
    return attemptAcquisitionSaleWithRuntime($game, 物品实例, 价格, npc, actor);
  });

  // Original statement 795, HTML line 52051
  $game.defineFunction('打开交易窗口', function 打开交易窗口(npc, actor = null) {
    openMerchantWindowWithRuntime($game, npc, actor);
  });

  // Original statement 796, HTML line 52095
  $game.defineFunction('尝试购买', function 尝试购买(物品, 价格, actor = null) {
    return attemptMerchantPurchaseWithRuntime($game, 物品, 价格, actor);
  });

  // Original statement 797, HTML line 52142
  $game.defineFunction('关闭交易窗口', function 关闭交易窗口() {
    closeCurrentLocalMerchantWindow($game);
  });
}
