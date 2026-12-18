import { runInventoryOperationWithLocalFallback } from '../../application/player-items.js';
import { useLocalInventoryItem } from '../../application/player-item-use.js';
import {
  acquireLocalCollectionEffectElement,
  recycleLocalCollectionEffectElement,
  showLocalCollectionEffect,
} from '../../application/collection-effects.js';
/**
 * features/inventory/items
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/inventory/items';

export function install($game) {
  // Original statement 746, HTML line 49764
  $game.defineFunction('处理销毁物品', function 处理销毁物品(唯一标识, 直接清理 = false, actor = null) {
    return runInventoryOperationWithLocalFallback($game, actor, 'destroyItem', 唯一标识, 直接清理);
  });

  // Original statement 747, HTML line 49827
  $game.addInitializer(747, function () {
    $game.initialize('收集特效池', { 文本: [], 滤镜: [] });
  });

  // Original statement 748, HTML line 49829
  $game.defineFunction('获取收集特效元素', function 获取收集特效元素(类型) {
    return acquireLocalCollectionEffectElement($game, 类型);
  });

  // Original statement 749, HTML line 49838
  $game.defineFunction('回收收集特效元素', function 回收收集特效元素(元素, 类型) {
    return recycleLocalCollectionEffectElement($game, 元素, 类型);
  });

  // Original statement 750, HTML line 49844
  $game.defineFunction('显示收集特效', function 显示收集特效(物品, 使用中文通道) {
    return showLocalCollectionEffect($game, 物品, 使用中文通道);
  });

  // Original statement 751, HTML line 49864
  $game.defineFunction('尝试收集物品', function 尝试收集物品(新物品, 直接收集 = false, actor = null) {
    return runInventoryOperationWithLocalFallback($game, actor, 'collectItem', 新物品, 直接收集);
  });

  // Original statement 752, HTML line 49923
  $game.defineFunction('使用背包物品', function 使用背包物品(物品标识) {
    return useLocalInventoryItem($game, 物品标识);
  });
}
