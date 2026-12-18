/**
 * entities/items/objects/急救绷带
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/objects/急救绷带';

import { useFirstAidBandageForRuntime } from '../../../application/item-first-aid-bandage.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { formatFirstAidBandageTooltip } from '../../../ui/items/first-aid-bandage-tooltip.js';

export function install($game) {
  // Original statement 366, HTML line 23435
  $game.addInitializer(366, function () {
    $game.initialize(
      '急救绷带',
      class 急救绷带 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '消耗品',
            名称: '急救绷带',
            图标: entityContent($game).state.render.图标映射.急救绷带,
            品质: 2,
            颜色索引: 0,
            堆叠数量: 配置.数量 || 1,
            最大堆叠数量: 16,
            效果描述: '恢复大量生命值，并移除中毒和火焰效果。',
            数据: {
              恢复量: 40 + (配置.强化 ? 20 : 0),
            },
            ...配置,
          });
          registerLocalPlayerItemUse($game, this, 急救绷带.prototype.使用, 'actor-first');
        }

        使用(actor = null) {
          return useFirstAidBandageForRuntime($game, this, actor);
        }

        获取提示() {
          return formatFirstAidBandageTooltip(this);
        }
      },
    );
  });
}
