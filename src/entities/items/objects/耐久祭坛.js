/**
 * entities/items/objects/耐久祭坛
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import {
  giveAltarRewardForRuntime,
  markLocalAltarInteractionTarget,
} from '../../../application/item-altars.js';

export const id = 'entities/items/objects/耐久祭坛';

export function install($game) {
  // Original statement 473, HTML line 32743
  $game.addInitializer(473, function () {
    $game.initialize(
      '耐久祭坛',
      class 耐久祭坛 extends entityContent($game).types.祭坛类 {
        constructor(配置 = {}) {
          super({
            名称: '耐久祭坛',
            效果描述: '激活后修复所有已装备物品的耐久。',
            ...配置,
          });
          markLocalAltarInteractionTarget($game, this, 耐久祭坛.prototype);
        }

        给予奖励(actor = null) {
          return giveAltarRewardForRuntime($game, this, actor);
        }
      },
    );
  });
}
