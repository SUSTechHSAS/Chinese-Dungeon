/**
 * entities/items/objects/推箱子目标
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/objects/推箱子目标';

export function install($game) {
  // Original statement 525, HTML line 37374
  $game.addInitializer(525, function () {
    $game.initialize(
      '推箱子目标',
      class 推箱子目标 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '推箱子目标',
            图标: entityContent($game).state.render.图标映射.推箱子目标,
            品质: 1,
            颜色索引: 4,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: false,
            效果描述: '将箱子推到这里来。',
            ...配置,
          });
        }
      },
    );
  });
}
