/**
 * entities/items/objects/荆棘种子
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/objects/荆棘种子';

import { useThornSeedForRuntime } from '../../../application/item-thorn.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { formatThornSeedTooltip } from '../../../ui/items/thorn-seed-tooltip.js';

export function install($game) {
  // Original statement 354, HTML line 22156
  $game.addInitializer(354, function () {
    $game.initialize(
      '荆棘种子',
      class 荆棘种子 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '种子',
            名称: '荆棘种子',
            图标: entityContent($game).state.render.图标映射.种子,
            品质: 1,
            颜色索引: 0, // 绿色系
            堆叠数量: 配置.数量 || Math.ceil(entityContent($game).state.game.prng.call(void 0) * 5),
            最大堆叠数量: 16,
            效果描述: '在相邻空格子播种，生成持续数回合的荆棘丛，可以用互动键收回。',
            强化: 配置.强化 || false, // 强化可能增加荆棘伤害或持续时间
            数据: {
              荆棘持续时间: 150 + (配置.强化 ? 100 : 0),
              荆棘伤害: 3 + (配置.强化 ? 2 : 0),
              减速概率: 0.6 + (配置.强化 ? 0.1 : 0),
              减速回合: 7,
              ...配置.数据,
            },
            ...配置,
          });
          registerLocalPlayerItemUse($game, this, 荆棘种子.prototype.使用, 'actor-first');
        }

        使用(actor = null) {
          return useThornSeedForRuntime($game, this, actor);
        }

        获取提示() {
          return formatThornSeedTooltip(this);
        }
      },
    );
  });
}
