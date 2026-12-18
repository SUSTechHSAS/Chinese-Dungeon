/**
 * entities/items/objects/魔法水晶
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import {
  interactMagicCrystalForRuntime,
  markLocalSpecialObjectInteractionTarget,
} from '../../../application/item-special-interactions.js';
import { getItemColorTableForRuntime } from '../../../application/item-presentation-context.js';

export const id = 'entities/items/objects/魔法水晶';

export function install($game) {
  // Original statement 493, HTML line 34686
  $game.addInitializer(493, function () {
    $game.initialize(
      '魔法水晶',
      class 魔法水晶 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: `${配置.水晶ID}水晶`,
            图标: entityContent($game).state.render.图标映射.水晶,
            品质: 5,
            颜色索引: 配置.颜色索引 || 0,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: true,
            效果描述: '一个蕴含着强大魔法能量的水晶，似乎是某种封印的核心。',
            数据: {
              水晶ID: 配置.水晶ID || '未知',
              已摧毁: false,
              管辖房间: 配置.管辖房间 || [],
            },
            ...配置,
          });
          markLocalSpecialObjectInteractionTarget($game, this, 魔法水晶.prototype);
        }

        尝试互动(actor = null) {
          return interactMagicCrystalForRuntime($game, this, actor);
        }

        get 颜色表() {
          return getItemColorTableForRuntime($game);
        }
      },
    );
  });
}
