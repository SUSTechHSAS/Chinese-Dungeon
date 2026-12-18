import { entityContent } from '../../../application/entity-content-context.js';
import { getScrollWallBlocksSightForRuntime } from '../../../application/switch-mechanisms.js';

/**
 * entities/items/objects/卷轴滚动墙
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/卷轴滚动墙';

export function install($game) {
  // Original statement 362, HTML line 23084
  $game.addInitializer(362, function () {
    $game.initialize(
      '卷轴滚动墙',
      class 卷轴滚动墙 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '卷轴滚动墙',
            图标: entityContent($game).state.render.图标映射.卷轴滚动墙,
            品质: 1,
            颜色索引: 4,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: false,

            效果描述: '阻挡视线的魔法墙壁，可通过开关控制。',
            数据: {
              开关控制: true,
              ...配置.数据,
            },
            ...配置,
          });
        }
        get 阻碍视野() {
          return getScrollWallBlocksSightForRuntime($game, this);
        }
        set 阻碍视野(值) {}
      },
    );
  });
}
