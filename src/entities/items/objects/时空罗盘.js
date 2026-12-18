import { entityContent } from '../../../application/entity-content-context.js';
import { useTimeCompassForRuntime } from '../../../application/item-time-compass.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { formatTimeCompassTooltip } from '../../../ui/items/time-compass-tooltip.js';
/**
 * entities/items/objects/时空罗盘
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/时空罗盘';

export function install($game) {
  // Original statement 436, HTML line 30072
  $game.addInitializer(436, function () {
    $game.initialize(
      '时空罗盘',
      class 时空罗盘 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '工具',
            名称: '时空罗盘',
            图标: entityContent($game).state.render.图标映射.沙漏,
            品质: 5,
            颜色索引: 4,
            最大堆叠数量: 1,
            效果描述: '激活后，扭曲时间，令所有怪物跳过其行动回合。每次使用都会消耗其耐久。',
            强化: 配置.强化 || false,
            数据: {
              耐久: 配置.耐久 || 15 + (配置.强化 ? 15 : 0),
              原耐久: 配置.原耐久 || 15 + (配置.强化 ? 15 : 0),
              能量消耗: 50,
              跳过回合数: 3 + (配置.强化 ? 3 : 0),
              ...配置.数据,
            },
            ...配置,
          });
          registerLocalPlayerItemUse($game, this, 时空罗盘.prototype.使用, 'actor-first');
        }

        使用(actor = null) {
          return useTimeCompassForRuntime($game, this, actor);
        }

        获取提示() {
          return formatTimeCompassTooltip(this, () => super.获取提示());
        }
      },
    );
  });
}
