import { entityContent } from '../../../application/entity-content-context.js';
import { collectPortalForRuntime } from '../../../application/item-portal.js';
import { getPortalTooltip } from '../../../ui/items/portal-tooltip.js';

/**
 * entities/items/objects/传送门
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/传送门';

export function install($game) {
  // Original statement 515, HTML line 36276
  $game.addInitializer(515, function () {
    $game.initialize(
      '传送门',
      class 传送门 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '传送门',
            图标: entityContent($game).state.render.图标映射.传送门,
            品质: 5,
            颜色索引: 1,
            能否拾起: true,
            是否正常物品: false,
            阻碍怪物: false,
            效果描述: '一个神秘的传送门，触碰它会被传送到未知的地方。',
            数据: {
              是否随机: true,
              目标X: null,
              目标Y: null,
              ...配置.数据,
            },
            ...配置,
          });
        }

        当被收集(进入者, actor) {
          return collectPortalForRuntime($game, this, 进入者, actor);
        }

        获取提示() {
          return getPortalTooltip(this);
        }

        使用() {
          return false;
        }
      },
    );
  });
}
