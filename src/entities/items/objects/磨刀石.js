/**
 * entities/items/objects/磨刀石
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import { formatWhetstoneTooltip } from '../../../ui/items/whetstone-tooltip.js';

export const id = 'entities/items/objects/磨刀石';

export function install($game) {
  // Original statement 360, HTML line 22959
  $game.addInitializer(360, function () {
    $game.initialize(
      '磨刀石',
      class 磨刀石 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '工具',
            名称: '磨刀石',
            图标: entityContent($game).state.render.图标映射.磨刀石,
            品质: 3,
            颜色索引: 4,
            最大堆叠数量: 1,
            效果描述: '用于融合，可强化武器。先放磨刀石，再放武器。',
            数据: {
              耐久: 5 + (配置.强化 ? 3 : 0),
              原耐久: 5 + (配置.强化 ? 3 : 0),
            },
            ...配置,
          });
        }
        使用() {
          return false;
        }

        获取提示() {
          return formatWhetstoneTooltip(this);
        }
      },
    );
  });
}
