import { entityContent } from '../../../application/entity-content-context.js';
import { useRecipeScrollForRuntime } from '../../../application/item-recipe-scroll.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { formatRecipeScrollTooltip } from '../../../ui/items/recipe-scroll-tooltip.js';

/**
 * entities/items/objects/配方卷轴
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/配方卷轴';

export function install($game) {
  // Original statement 441, HTML line 30416
  $game.addInitializer(441, function () {
    $game.initialize(
      '配方卷轴',
      class 配方卷轴 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          const recipe = 配置.recipeData || {
            输入: ['未知物品A', '未知物品B'],
            输出类: '未知物品C',
            输出类名称: '未知物品C',
            说明: '一个神秘的配方',
          };
          super({
            类型: '其他',
            名称: `配方: ${recipe.输出类名称 || recipe.输出类}`,
            图标: entityContent($game).state.render.图标映射.卷轴,
            品质: 2,
            颜色索引: 1,
            效果描述: `学习一个物品融合配方！`,
            是否正常物品: true,
            能否拾起: true,
            数据: {
              recipe: recipe,
              层数: 配置.层数,
              已解锁: true, // Recipe scrolls are always "readable"
            },
            ...配置,
          });
          registerLocalPlayerItemUse($game, this, 配方卷轴.prototype.使用, 'actor-first');
        }

        使用(actor) {
          return useRecipeScrollForRuntime($game, this, actor);
        }

        获取提示() {
          return formatRecipeScrollTooltip(this, () => super.获取提示());
        }
      },
    );
  });
}
