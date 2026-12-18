/**
 * entities/base/祭坛类
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
import {
  activateAltarForRuntime,
  damageAltarForRuntime,
  giveAltarRewardForRuntime,
  initializeAltarForRuntime,
  markLocalAltarInteractionTarget,
  tryInteractAltarForRuntime,
} from '../../application/item-altars.js';
import { getAltarHint } from '../../ui/items/altar-tooltip.js';

export const id = 'entities/base/祭坛类';

export function install($game) {
  // Original statement 471, HTML line 32442
  $game.addInitializer(471, function () {
    $game.initialize(
      '祭坛类',
      class 祭坛类 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '祭坛',
            图标: entityContent($game).state.render.图标映射.祭坛,
            是否正常物品: false,
            品质: 4,
            颜色索引: 3,
            能否拾起: false,
            ...配置,
            数据: {
              已激活: false,
              激活条件: null,
              ...(配置.数据 instanceof Map ? Object.fromEntries(配置.数据) : 配置.数据),
            },
          });
          initializeAltarForRuntime($game, this, 配置);
          markLocalAltarInteractionTarget($game, this, 祭坛类.prototype);
        }

        尝试互动(actor = null) {
          return tryInteractAltarForRuntime($game, this, actor);
        }

        当被攻击(伤害, 来源, actor = null) {
          return damageAltarForRuntime($game, this, actor, 伤害, 来源);
        }

        激活(actor = null) {
          return activateAltarForRuntime($game, this, actor);
        }

        给予奖励(actor = null) {
          return giveAltarRewardForRuntime($game, this, actor);
        }

        获取提示() {
          return getAltarHint(this);
        }
      },
    );
  });
}
