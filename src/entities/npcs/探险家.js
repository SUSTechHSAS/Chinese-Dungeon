/**
 * entities/npcs/探险家
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/npcs/探险家';

import { markActorInteractionTarget } from './actor-interaction-target.js';
import { openExplorerAcquisitionSession } from '../../application/player-npc-sessions.js';
import { quoteExplorerAcquisitionPrice } from '../../application/player-trading-quotes.js';
import { generateExplorerDemand } from '../../application/npc-trading-generation.js';

export function install($game) {
  // Original statement 456, HTML line 31522
  $game.addInitializer(456, function () {
    $game.initialize(
      '探险家',
      class 探险家 extends entityContent($game).types.物品 {
        constructor(配置) {
          super({
            类型: 'NPC',
            名称: '探险家',
            图标: entityContent($game).state.render.图标映射.探险家,
            品质: 3,
            颜色索引: 3,
            能否拾起: false,
            是否正常物品: false, // 不直接出现在掉落池
            效果描述: '一位经验丰富的探险家，愿意用金币换取你的发现。',
            数据: {
              收购需求: [], // { 名称: "钢制长剑", 品质下限: 1, 强化需求: false, 数量: 1 }
              需求层数: 配置.需求层数 ?? entityContent($game).state.world.当前层数 ?? 0,
              交易次数: 5 + Math.floor(entityContent($game).state.game.prng.call(void 0) * 6), // 随机交易次数
            },
          });
          if (!配置.库存物品) {
            this.生成收购需求(this.自定义数据.get('需求层数'));
          }
          markActorInteractionTarget(this);
        }

        生成收购需求(层数) {
          return generateExplorerDemand($game, this, 层数);
        }

        计算收购价格(物品实例, 需求) {
          return quoteExplorerAcquisitionPrice($game, 物品实例, 需求);
        }

        使用(actor = null) {
          return openExplorerAcquisitionSession($game, this, actor);
        }
      },
    );
  });
}
