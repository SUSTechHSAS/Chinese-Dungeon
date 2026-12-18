import { entityContent } from '../../../application/entity-content-context.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { useEmptyBucketForRuntime } from '../../../application/bucket-liquids.js';

/**
 * entities/items/objects/空桶
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/空桶';

export function install($game) {
  // Original statement 432, HTML line 29806
  $game.addInitializer(432, function () {
    $game.initialize(
      '空桶',
      class 空桶 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '工具',
            名称: '空桶',
            图标: entityContent($game).state.render.图标映射.桶,
            品质: 1,
            颜色索引: 0,
            最大堆叠数量: 1,
            效果描述: '可以收集附近的水或岩浆。装备时能抵挡一次爆炸伤害。',
            材质: entityContent($game).data.材质.普通,
            强化: 配置.强化 || false,
            ...配置,
            数据: {
              耐久: 50 + (配置.强化 ? 50 : 0),
              原耐久: 50 + (配置.强化 ? 50 : 0),
              ...配置.数据,
            },
          });
          registerLocalPlayerItemUse($game, this, 空桶.prototype.使用, 'actor-first');
        }

        使用(actor = null) {
          return useEmptyBucketForRuntime($game, this, actor);
        }
      },
    );
  });
}
