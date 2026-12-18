/**
 * entities/items/armor/水鞋
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/armor/水鞋';

export function install($game) {
  // Original statement 435, HTML line 30056
  $game.addInitializer(435, function () {
    $game.initialize(
      '水鞋',
      class 水鞋 extends entityContent($game).types.防御装备类 {
        constructor(配置 = {}) {
          super({
            名称: '水鞋',
            图标: entityContent($game).state.render.图标映射.水鞋,
            品质: 2,
            颜色索引: 1,
            防御力: 1,
            效果描述: `在水中时，你的移动步数增加 ${1 + (配置.强化 ? 1 : 0)}。`,
            耐久: 100,
            强化: 配置.强化 || false,
            ...配置,
          });
        }
      },
    );
  });
}
