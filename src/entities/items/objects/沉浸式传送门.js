import { entityContent } from '../../../application/entity-content-context.js';
import {
  checkImmersivePortalCollectionWithRuntime,
  getDefaultImmersivePortalIdForRuntime,
} from '../../../application/portals.js';
import { getImmersivePortalColorIndexForRuntime } from '../../../application/item-presentation-context.js';

/**
 * entities/items/objects/沉浸式传送门
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/沉浸式传送门';

export function install($game) {
  // Original statement 387, HTML line 25751
  $game.addInitializer(387, function () {
    $game.initialize(
      '沉浸式传送门',
      class 沉浸式传送门 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '沉浸式传送门',
            图标: entityContent($game).state.render.图标映射.沉浸式传送门,
            品质: 5,
            能否拾起: true,
            是否为隐藏物品: true,
            是否正常物品: false,
            阻碍怪物: false,
            效果描述: '连接两个时空节点的传送门。',
            ...配置,
            数据: {
              传送门ID: getDefaultImmersivePortalIdForRuntime($game, 配置),
              ...配置.数据,
            },
          });
        }

        get 颜色索引() {
          return getImmersivePortalColorIndexForRuntime($game, this.自定义数据.get('传送门ID'));
        }
        set 颜色索引(值) {}

        当被收集(进入者, actor = undefined) {
          return checkImmersivePortalCollectionWithRuntime($game, 进入者, actor);
        }
      },
    );
  });
}
