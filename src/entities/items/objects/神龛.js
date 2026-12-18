/**
 * entities/items/objects/神龛
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import {
  executeShrineWishForRuntime,
  markLocalShrineInteractionTarget,
  tryInteractShrineForRuntime,
} from '../../../application/item-shrine.js';
import { formatShrineTooltip } from '../../../ui/items/shrine-tooltip.js';

export const id = 'entities/items/objects/神龛';

export function install($game) {
  // Original statement 454, HTML line 31365
  $game.addInitializer(454, function () {
    $game.initialize(
      '神龛',
      class 神龛 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '神龛',
            图标: entityContent($game).state.render.图标映射.神龛,
            品质: 5,
            颜色索引: 4,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: true,
            效果描述: '一座散发着因果气息的古老神龛，许下你的愿望吧...',
            数据: {
              已许愿: false,
            },
            ...配置,
          });
          markLocalShrineInteractionTarget(this, 神龛.prototype);
        }

        尝试互动(actor = null) {
          return tryInteractShrineForRuntime($game, this, actor);
        }

        执行许愿(actor = null) {
          return executeShrineWishForRuntime($game, this, actor);
        }

        获取提示() {
          return formatShrineTooltip(this);
        }
      },
    );
  });
}
