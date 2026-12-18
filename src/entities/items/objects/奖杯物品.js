/**
 * entities/items/objects/奖杯物品
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import {
  interactTrophyForRuntime,
  markLocalSpecialObjectInteractionTarget,
} from '../../../application/item-special-interactions.js';

export const id = 'entities/items/objects/奖杯物品';

export function install($game) {
  // Original statement 497, HTML line 34898
  $game.addInitializer(497, function () {
    $game.initialize(
      '奖杯物品',
      class 奖杯物品 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '胜利奖杯',
            图标: entityContent($game).state.render.图标映射.奖杯,
            品质: 5,
            颜色索引: 4,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: true,
            效果描述: '一座闪耀的奖杯，纪念着你来之不易的胜利。',
            ...配置,
          });
          markLocalSpecialObjectInteractionTarget($game, this, 奖杯物品.prototype);
        }

        尝试互动(actor = null) {
          return interactTrophyForRuntime($game, this, actor);
        }
      },
    );
  });
}
