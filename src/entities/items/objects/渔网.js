import { entityContent } from '../../../application/entity-content-context.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { useFishingNetForRuntime } from '../../../application/item-webs.js';

/**
 * entities/items/objects/渔网
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/渔网';

export function install($game) {
  // Original statement 464, HTML line 31957
  $game.addInitializer(464, function () {
    $game.initialize(
      '渔网',
      class 渔网 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '工具',
            名称: '渔网',
            图标: entityContent($game).state.render.图标映射.渔网,
            品质: 2,
            颜色索引: 3,
            堆叠数量: 配置.数量 || 1,
            最大堆叠数量: 16,
            效果描述: '在脚下2x2的区域放置一张大网。',
            ...配置,
          });
          registerLocalPlayerItemUse($game, this, 渔网.prototype.使用, 'actor-first');
        }
        使用(actor = null) {
          return useFishingNetForRuntime($game, this, actor);
        }
      },
    );
  });
}
