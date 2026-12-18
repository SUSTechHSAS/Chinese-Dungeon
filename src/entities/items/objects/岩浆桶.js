import { entityContent } from '../../../application/entity-content-context.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { useMoltenBucketForRuntime } from '../../../application/bucket-liquids.js';

/**
 * entities/items/objects/岩浆桶
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/岩浆桶';

export function install($game) {
  // Original statement 430, HTML line 29660
  $game.addInitializer(430, function () {
    $game.initialize(
      '岩浆桶',
      class 岩浆桶 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '工具',
            名称: '岩浆桶',
            图标: entityContent($game).state.render.图标映射.桶,
            品质: 2,
            颜色索引: entityContent($game).data.效果名称编号映射.火焰,
            最大堆叠数量: 1,
            效果描述: '将岩浆倾倒在玩家当前格子。',
            强化: 配置.强化 || false,
            材质: entityContent($game).data.材质.普通,
            ...配置,
            数据: {
              耐久: 50 + (配置.强化 ? 50 : 0),
              原耐久: 50 + (配置.强化 ? 50 : 0),
              ...配置.数据,
            },
          });
          registerLocalPlayerItemUse($game, this, 岩浆桶.prototype.使用, 'actor-first');
        }

        使用(actor = null) {
          return useMoltenBucketForRuntime($game, this, actor);
        }
      },
    );
  });
}
