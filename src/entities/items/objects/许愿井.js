/**
 * entities/items/objects/许愿井
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/objects/许愿井';

import {
  executeWishingWellForRuntime,
  markLocalWishingWellInteractionTarget,
  tryInteractWishingWellForRuntime,
} from '../../../application/item-wishing-well.js';

export function install($game) {
  // Original statement 461, HTML line 31792
  $game.addInitializer(461, function () {
    $game.initialize(
      '许愿井',
      class 许愿井 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '工具',
            名称: '许愿井',
            图标: entityContent($game).state.render.图标映射.许愿井,
            品质: 4,
            颜色索引: 1,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: true,
            效果描述: '投入一件装备，许愿泉之精灵将其强化。但也可能一无所获。',
            数据: {
              已使用: false,
            },
            ...配置,
          });
          markLocalWishingWellInteractionTarget(this, 许愿井.prototype);
        }
        尝试互动(actor = null) {
          return tryInteractWishingWellForRuntime($game, this, actor);
        }
        执行许愿(actor = null, 物品列表 = null) {
          return executeWishingWellForRuntime($game, this, actor, 物品列表);
        }
      },
    );
  });
}
