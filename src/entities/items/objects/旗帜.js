/**
 * entities/items/objects/旗帜
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import {
  interactVictoryFlagForRuntime,
  markLocalSpecialObjectInteractionTarget,
} from '../../../application/item-special-interactions.js';

export const id = 'entities/items/objects/旗帜';

export function install($game) {
  // Original statement 494, HTML line 34759
  $game.addInitializer(494, function () {
    $game.initialize(
      '旗帜',
      class 旗帜 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '胜利旗帜',
            图标: entityContent($game).state.render.图标映射.旗帜,
            品质: 5,
            颜色索引: 2,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: false,
            效果描述: '触碰它，宣告你的胜利！',
            ...配置,
          });
          markLocalSpecialObjectInteractionTarget($game, this, 旗帜.prototype);
        }

        尝试互动(actor = null) {
          return interactVictoryFlagForRuntime($game, this, actor);
        }
      },
    );
  });
}
