import { serializeItemForRuntime } from '../application/item-serialization.js';
import { restoreItem } from '../features/items/restoration.js';
import { getLocalItemRestorationPorts } from '../application/item-restoration.js';

/** The v1 item save protocol owns both encoding and restoration. */
export const id = 'persistence/items';

export function install($game) {
  // Original statement 982, HTML line 62547
  $game.defineFunction('序列化物品', function 序列化物品(物品实例) {
    return serializeItemForRuntime($game, 物品实例);
  });

  /**
   * Restore one item while sharing symbol identity with other save references.
   * @param {object} 物品数据
   * @param {Map<string, symbol>} 全局物品标识映射
   */
  // Original statement 985, HTML line 63077
  $game.defineFunction('恢复物品', function 恢复物品(物品数据, 全局物品标识映射) {
    return restoreItem(getLocalItemRestorationPorts($game), 物品数据, 全局物品标识映射);
  });
}
