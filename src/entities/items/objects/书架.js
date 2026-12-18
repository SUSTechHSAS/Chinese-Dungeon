/**
 * entities/items/objects/书架
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/objects/书架';

import {
  markLocalBookshelfInteractionTarget,
  useBookshelfForRuntime,
} from '../../../application/item-bookshelf.js';

export function install($game) {
  // Original statement 395, HTML line 26369
  $game.addInitializer(395, function () {
    $game.initialize(
      '书架',
      class 书架 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          const hasContent =
            配置.有内容 !== undefined ? 配置.有内容 : entityContent($game).state.game.prng.call(void 0) < 0.2;
          super({
            类型: '地形',
            名称: hasContent ? '古老的书架' : '空书架',
            图标: entityContent($game).state.render.图标映射.书架,
            品质: 3,
            颜色索引: 2,
            能否拾起: false,
            阻碍怪物: false,
            是否正常物品: false,
            效果描述: hasContent
              ? '互动一次可以随机获得一个已解锁的卷轴或融合配方。'
              : '这个书架上空空如也，积满了灰尘。',
            数据: {
              已使用: !hasContent,
              ...配置.数据,
            },
            ...配置,
          });
          markLocalBookshelfInteractionTarget(this, 书架.prototype);
        }

        使用(actor = null) {
          return useBookshelfForRuntime($game, this, actor);
        }

        尝试互动(actor = null) {
          return useBookshelfForRuntime($game, this, actor);
        }
      },
    );
  });
}
