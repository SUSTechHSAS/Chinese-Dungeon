import { entityContent } from '../../../application/entity-content-context.js';
import {
  markLocalSignInteractionTarget,
  showSignForRuntime,
  tryInteractSignForRuntime,
} from '../../../application/item-sign.js';

/**
 * entities/items/objects/告示牌
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/告示牌';

export function install($game) {
  // Original statement 526, HTML line 37390
  $game.addInitializer(526, function () {
    $game.initialize(
      '告示牌',
      class 告示牌 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '告示牌',
            图标: entityContent($game).state.render.图标映射.告示牌,
            品质: 2,
            颜色索引: 2,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: true,
            效果描述: '一块可以写字的牌子。',
            数据: {
              内容: '这里写着一些文字...',
              隐藏: false,
              通知形式: '弹窗',
              屏显字体大小: '4rem',
              屏显颜色: '#FFFFFF',
              屏显持续时间: 3000,
              ...配置.数据,
            },
            ...配置,
          });
          markLocalSignInteractionTarget(this, 告示牌.prototype);
        }

        尝试互动(actor = null) {
          return tryInteractSignForRuntime($game, this, actor);
        }

        显示内容(actor = null) {
          return showSignForRuntime($game, this, actor);
        }

        get 是否为隐藏物品() {
          return this.自定义数据.get('隐藏') || false;
        }
        set 是否为隐藏物品(值) {
          this.自定义数据.set('隐藏', 值);
        }
      },
    );
  });
}
