import { entityContent } from '../../../application/entity-content-context.js';
import { useEnergyFurnaceForRuntime } from '../../../application/item-energy-furnace.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { formatEnergyFurnaceTooltip } from '../../../ui/items/energy-furnace-tooltip.js';
/**
 * entities/items/objects/能量熔炉
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/能量熔炉';

export function install($game) {
  // Original statement 356, HTML line 22385
  $game.addInitializer(356, function () {
    $game.initialize(
      '能量熔炉',
      class 能量熔炉 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '工具',
            名称: '能量熔炉',
            图标: entityContent($game).state.render.图标映射.能量熔炉,
            品质: 3,
            颜色索引: 4,
            最大堆叠数量: 1,
            效果描述: '消耗能量，少量修复所有已装备物品的耐久。',
            强化: 配置.强化 || false, // 强化降低消耗或增加修复量
            数据: {
              能量消耗: 90 - (配置.强化 ? 15 : 0),
              修复比例: 0.1 + (配置.强化 ? 0.05 : 0), // 修复最大耐久的10%，强化+5%
              固定修复量: 5 + (配置.强化 ? 3 : 0), // 或至少修复5点，强化+3
            },
            ...配置,
          });
          registerLocalPlayerItemUse($game, this, 能量熔炉.prototype.使用, 'actor-first');
        }

        使用(actor = null) {
          return useEnergyFurnaceForRuntime($game, this, actor);
        }

        获取提示() {
          return formatEnergyFurnaceTooltip(this, () => super.获取提示());
        }
      },
    );
  });
}
