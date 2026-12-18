/**
 * entities/items/objects/推箱子箱子
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/objects/推箱子箱子';

export function install($game) {
  // Original statement 524, HTML line 37357
  $game.addInitializer(524, function () {
    $game.initialize(
      '推箱子箱子',
      class 推箱子箱子 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '推箱子箱子',
            图标: entityContent($game).state.render.图标映射.推箱子箱子,
            品质: 1,
            颜色索引: 4,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: true,
            效果描述: '一个可以被推动的箱子。',
            ...配置,
          });
        }
      },
    );
  });
}
