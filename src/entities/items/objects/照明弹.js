/**
 * entities/items/objects/照明弹
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/objects/照明弹';

import { useFlareForRuntime } from '../../../application/item-flare.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';

export function install($game) {
  // Original statement 368, HTML line 23542
  $game.addInitializer(368, function () {
    $game.initialize(
      '照明弹',
      class 照明弹 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '工具',
            名称: '照明弹',
            图标: entityContent($game).state.render.图标映射.照明弹,
            品质: 2,
            颜色索引: 2,
            最大堆叠数量: 1,
            效果描述: '使用后点亮大片区域，持续15回合。',
            数据: {
              耐久: 3 + (配置.强化 ? 2 : 0),
              原耐久: 3 + (配置.强化 ? 2 : 0),
            },
            ...配置,
          });
          registerLocalPlayerItemUse($game, this, 照明弹.prototype.使用, 'actor-first');
        }

        使用(actor = null) {
          return useFlareForRuntime($game, this, actor);
        }
      },
    );
  });
}
