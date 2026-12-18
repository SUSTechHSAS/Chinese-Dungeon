import { entityContent } from '../../../application/entity-content-context.js';
import { useSmokeBombForRuntime } from '../../../application/item-smoke-bomb.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
/**
 * entities/items/objects/烟雾弹
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/烟雾弹';

export function install($game) {
  // Original statement 490, HTML line 34431
  $game.addInitializer(490, function () {
    $game.initialize(
      '烟雾弹',
      class 烟雾弹 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '消耗品',
            名称: '烟雾弹',
            图标: entityContent($game).state.render.图标映射.烟雾弹,
            品质: 3,
            颜色索引: 2,
            堆叠数量: 配置.数量 || 1,
            最大堆叠数量: 16,
            效果描述: '制造一片烟雾，藏身其中可以免疫伤害且不会被怪物发现。',
            强化: 配置.强化 || false,
            ...配置,
            数据: {
              扩散范围: 配置.扩散范围 ?? 25,
              持续时间: 配置.持续时间 ?? 10 + (配置.强化 ? 5 : 0),
            },
          });
          registerLocalPlayerItemUse($game, this, 烟雾弹.prototype.使用, 'actor-first');
        }

        使用(actor = null) {
          return useSmokeBombForRuntime($game, this, actor);
        }
      },
    );
  });
}
