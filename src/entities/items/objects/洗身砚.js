/**
 * entities/items/objects/洗身砚
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import {
  markLocalCleansingStoneInteractionTarget,
  tryInteractCleansingStoneForRuntime,
  useCleansingStoneForRuntime,
} from '../../../application/item-cleansing-stone.js';
import { formatCleansingStoneTooltip } from '../../../ui/items/cleansing-stone-tooltip.js';
export const id = 'entities/items/objects/洗身砚';

export function install($game) {
  // Original statement 427, HTML line 29371
  $game.addInitializer(427, function () {
    $game.initialize(
      '洗身砚',
      class 洗身砚 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '洗身砚',
            图标: entityContent($game).state.render.图标映射.洗身砚,
            品质: 4,
            颜色索引: 1,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: true,
            效果描述: '一座古朴的石砚，似乎能洗净尘世间的因果。',
            数据: {
              已使用: false,
            },
            ...配置,
          });
          markLocalCleansingStoneInteractionTarget(this, 洗身砚.prototype);
        }

        尝试互动(actor = null) {
          return tryInteractCleansingStoneForRuntime($game, this, actor);
        }

        使用(actor = null) {
          return useCleansingStoneForRuntime($game, this, actor);
        }

        获取提示() {
          return formatCleansingStoneTooltip(this);
        }
      },
    );
  });
}
