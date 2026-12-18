import { entityContent } from '../../../application/entity-content-context.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { useBloodWaterBucketForRuntime } from '../../../application/bucket-liquids.js';

/**
 * entities/items/objects/血水桶
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/血水桶';

export function install($game) {
  // Original statement 434, HTML line 29987
  $game.addInitializer(434, function () {
    $game.initialize(
      '血水桶',
      class 血水桶 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '工具',
            名称: '血水桶',
            图标: entityContent($game).state.render.图标映射.桶,
            品质: 3,
            颜色索引: 4,
            最大堆叠数量: 1,
            效果描述: '倒出具有生命力的血水。',
            强化: 配置.强化 || false,
            材质: entityContent($game).data.材质.普通,
            ...配置,
            数据: {
              耐久: 50 + (配置.强化 ? 50 : 0),
              原耐久: 50 + (配置.强化 ? 50 : 0),
              ...配置.数据,
            },
          });
          registerLocalPlayerItemUse($game, this, 血水桶.prototype.使用, 'actor-first');
        }

        使用(actor = null) {
          return useBloodWaterBucketForRuntime($game, this, actor);
        }
      },
    );
  });
}
