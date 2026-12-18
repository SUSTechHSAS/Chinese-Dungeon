/**
 * entities/npcs/神秘商人
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/npcs/神秘商人';

import { markActorInteractionTarget } from './actor-interaction-target.js';
import { openMerchantTradingSession } from '../../application/player-trading-session.js';
import { quoteMerchantItemPrice } from '../../application/player-trading-quotes.js';
import { generateMerchantInventory } from '../../application/npc-trading-generation.js';

export function install($game) {
  // Original statement 455, HTML line 31425
  $game.addInitializer(455, function () {
    $game.initialize(
      '神秘商人',
      class 神秘商人 extends entityContent($game).types.物品 {
        constructor(配置) {
          super({
            类型: 'NPC',
            名称: '神秘商人',
            图标: entityContent($game).state.render.图标映射.神秘商人,
            品质: 4,
            颜色索引: 3,
            能否拾起: false,
            效果描述: '毫无卵用的奸商',
            是否正常物品: false,
            数据: {
              库存: 配置.库存 || [],
              商品层数: 配置.商品层数 ?? entityContent($game).state.world.当前层数 ?? 0,
              刷新次数: 3, // 可交易次数
            },
          });
          this.能否拾起 = false;
          markActorInteractionTarget(this);
          if (!配置.库存物品) {
            this.生成库存(Math.max(this.自定义数据.get('商品层数'), 0));
          }
        }
        使用(actor = null) {
          return openMerchantTradingSession($game, this, actor);
        }
        生成库存(层数) {
          return generateMerchantInventory($game, this, 层数);
        }

        获取价格(物品, actor = null) {
          return quoteMerchantItemPrice($game, this, 物品, actor);
        }
      },
    );
  });
}
