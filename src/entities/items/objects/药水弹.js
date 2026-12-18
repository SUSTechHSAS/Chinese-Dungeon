import { entityContent } from '../../../application/entity-content-context.js';
import {
  getConnectedPotionWaterForRuntime,
  removePotionBombForRuntime,
  triggerPotionBombForRuntime,
} from '../../../application/item-potion-bomb.js';

/**
 * entities/items/objects/药水弹
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/药水弹';

export function install($game) {
  // Original statement 519, HTML line 36873
  $game.addInitializer(519, function () {
    $game.initialize(
      '药水弹',
      class 药水弹 extends entityContent($game).types.炸弹 {
        constructor(配置 = {}) {
          super({
            ...配置,
            名称: `${配置.药水名称 || '药水'}弹`,
            //图标: 图标映射.药水弹,
            效果描述: `爆炸后在范围内施加 ${配置.药水效果 || '未知'} 效果。`,
            爆炸范围: 3,
            数据: {
              药水效果: 配置.药水效果,
              药水颜色: 配置.药水颜色,
              药水图标: 配置.药水图标,
              药水持续: 配置.药水持续,
              药水强度: 配置.药水强度,
              ...配置.数据,
            },
          });
          this.颜色索引 = 配置.颜色索引;
        }
        获取连通水域(起始X, 起始Y, 已处理全局水域) {
          return getConnectedPotionWaterForRuntime($game, 起始X, 起始Y, 已处理全局水域, this);
        }

        触发爆炸(actor = null) {
          return triggerPotionBombForRuntime($game, this, actor);
        }

        移除自身() {
          return removePotionBombForRuntime($game, this);
        }
      },
    );
  });
}
