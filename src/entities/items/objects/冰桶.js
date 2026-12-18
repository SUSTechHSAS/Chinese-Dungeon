import { entityContent } from '../../../application/entity-content-context.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { useIceBucketForRuntime } from '../../../application/bucket-liquids.js';

/**
 * entities/items/objects/冰桶
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/冰桶';

export function install($game) {
  // Original statement 433, HTML line 29904
  $game.addInitializer(433, function () {
    $game.initialize(
      '冰桶',
      class 冰桶 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '工具',
            名称: '冰桶',
            图标: entityContent($game).state.render.图标映射.桶,
            品质: 1,
            颜色索引: 1,
            最大堆叠数量: 1,
            效果描述: '可以将冰块倾倒在周围，制造一片冰面。强化后倒出血冰。',
            强化: 配置.强化 || false,
            材质: entityContent($game).data.材质.普通,
            ...配置,
            数据: {
              耐久: 50 + (配置.强化 ? 50 : 0),
              原耐久: 50 + (配置.强化 ? 50 : 0),
              ...配置.数据,
            },
          });
          registerLocalPlayerItemUse($game, this, 冰桶.prototype.使用, 'actor-first');
        }

        使用(actor = null) {
          return useIceBucketForRuntime($game, this, actor);
        }
      },
    );
  });
}
