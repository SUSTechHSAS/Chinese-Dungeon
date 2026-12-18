/**
 * entities/items/objects/物品祭坛
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import {
  generateItemAltarStockForRuntime,
  initializeItemAltarStockForRuntime,
  giveAltarRewardForRuntime,
  markLocalAltarInteractionTarget,
} from '../../../application/item-altars.js';

export const id = 'entities/items/objects/物品祭坛';

export function install($game) {
  // Original statement 472, HTML line 32678
  $game.addInitializer(472, function () {
    $game.initialize(
      '物品祭坛',
      class 物品祭坛 extends entityContent($game).types.祭坛类 {
        constructor(配置 = {}) {
          super({
            名称: '物品祭坛',
            效果描述: '激活后获得一件强大的物品！',
            ...配置,
            数据: {
              库存: [],
              ...(配置.数据 instanceof Map ? Object.fromEntries(配置.数据) : 配置.数据),
            },
          });
          initializeItemAltarStockForRuntime($game, this, 配置);
          markLocalAltarInteractionTarget($game, this, 物品祭坛.prototype);
        }

        生成库存() {
          return generateItemAltarStockForRuntime($game, this);
        }

        给予奖励(actor = null) {
          return giveAltarRewardForRuntime($game, this, actor);
        }
      },
    );
  });
}
