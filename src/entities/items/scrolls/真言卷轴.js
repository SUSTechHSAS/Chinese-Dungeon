import { entityContent } from '../../../application/entity-content-context.js';
import { runScrollOperation } from '../../../application/item-scrolls.js';
import { useRevealingScroll } from '../../../features/items/scroll-actions.js';
import { formatRevealingScrollTooltip } from '../../../ui/items/revealing-scroll-tooltip.js';
/**
 * entities/items/scrolls/真言卷轴
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/scrolls/真言卷轴';

export function install($game) {
  // Original statement 408, HTML line 27873
  $game.addInitializer(408, function () {
    $game.initialize(
      '真言卷轴',
      class 真言卷轴 extends entityContent($game).types.卷轴类 {
        constructor(配置) {
          super({
            名称: '真言卷轴',
            图标: entityContent($game).state.render.图标映射.真言卷轴,
            品质: 4,
            强化: 配置.强化 || false,
            效果描述: '揭示装备中所有卷轴的奥秘，每个卷轴消耗30能量。有使用次数限制。', // 效果描述已更新
            能量消耗: 30,
            已解锁: 配置.已解锁 || false,
            最大堆叠数量: 1, // 增加此项，确保不可堆叠
            数据: {
              // 核心改动：增加耐久度
              耐久: 配置.耐久 || 3 + (配置.强化 ? 2 : 0), // 普通3次，强化后5次
              原耐久: 3 + (配置.强化 ? 2 : 0),
            },
          });
        }

        使用() {
          return runScrollOperation(this, $game, 'use', ({ actor, ports }) =>
            useRevealingScroll(actor, this, ports),
          );
        }

        获取提示() {
          return formatRevealingScrollTooltip(this, () => super.获取提示());
        }
      },
    );
  });
}
