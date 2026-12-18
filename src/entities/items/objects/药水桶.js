import { entityContent } from '../../../application/entity-content-context.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { usePotionBucketForRuntime } from '../../../application/bucket-liquids.js';

/**
 * entities/items/objects/药水桶
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/药水桶';

export function install($game) {
  // Original statement 520, HTML line 37061
  $game.addInitializer(520, function () {
    $game.initialize(
      '药水桶',
      class 药水桶 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '工具',
            名称: `${配置.药水名称 || '药水'}桶`,
            图标: entityContent($game).state.render.图标映射.桶,
            品质: 3,
            颜色索引: 配置.颜色索引 ?? 0,
            最大堆叠数量: 1,
            效果描述: `倒出${配置.药水名称 || '药水'}水域，它会缓慢扩散。`,
            强化: 配置.强化 || false,
            材质: entityContent($game).data.材质.普通,
            ...配置,
            数据: {
              耐久: 50 + (配置.强化 ? 50 : 0),
              原耐久: 50 + (配置.强化 ? 50 : 0),
              药水效果: 配置.药水效果,
              药水颜色: 配置.药水颜色,
              药水图标: 配置.药水图标,
              药水持续: 配置.药水持续,
              药水强度: 配置.药水强度,
              ...配置.数据,
            },
          });
          registerLocalPlayerItemUse($game, this, 药水桶.prototype.使用, 'actor-first');
        }

        使用(actor = null) {
          return usePotionBucketForRuntime($game, this, actor);
        }
      },
    );
  });
}
