/**
 * entities/items/objects/背包扩容祭坛
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import {
  giveAltarRewardForRuntime,
  markLocalAltarInteractionTarget,
} from '../../../application/item-altars.js';

export const id = 'entities/items/objects/背包扩容祭坛';

export function install($game) {
  // Original statement 474, HTML line 32777
  $game.addInitializer(474, function () {
    $game.initialize(
      '背包扩容祭坛',
      class 背包扩容祭坛 extends entityContent($game).types.祭坛类 {
        constructor(配置 = {}) {
          super({
            名称: '背包扩容祭坛',
            效果描述: '激活后永久扩展你的背包容量！',
            ...配置,
            数据: {
              扩容量: 2,
              最大扩展至: 24,
              ...(配置.数据 instanceof Map ? Object.fromEntries(配置.数据) : 配置.数据),
            },
          });
          markLocalAltarInteractionTarget($game, this, 背包扩容祭坛.prototype);
        }

        给予奖励(actor = null) {
          return giveAltarRewardForRuntime($game, this, actor);
        }
      },
    );
  });
}
