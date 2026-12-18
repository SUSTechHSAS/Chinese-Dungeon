/**
 * entities/items/objects/毒气瓶
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/objects/毒气瓶';

import { usePoisonGasBottleForRuntime } from '../../../application/item-poison-gas-bottle.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { getEffectColorTableForRuntime } from '../../../application/item-presentation-context.js';

export function install($game) {
  // Original statement 438, HTML line 30212
  $game.addInitializer(438, function () {
    $game.initialize(
      '毒气瓶',
      class 毒气瓶 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '消耗品',
            名称: '毒气瓶',
            图标: entityContent($game).state.render.图标映射.毒气瓶,
            品质: 2,
            颜色索引: entityContent($game).data.效果名称编号映射.中毒,
            堆叠数量: 配置.数量 || 1,
            最大堆叠数量: 8,
            效果描述: '在玩家周围3x3区域释放一片毒气云。',
            强化: 配置.强化 || false,
            ...配置,
          });
          registerLocalPlayerItemUse($game, this, 毒气瓶.prototype.使用, 'actor-first');
        }

        使用(actor = null) {
          return usePoisonGasBottleForRuntime($game, this, actor);
        }
        get 颜色表() {
          return getEffectColorTableForRuntime($game);
        }
      },
    );
  });
}
