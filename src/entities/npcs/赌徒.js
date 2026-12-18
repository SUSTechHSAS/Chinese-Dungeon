/**
 * entities/npcs/赌徒
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/npcs/赌徒';

import { markActorInteractionTarget } from './actor-interaction-target.js';
import { runGamblerNpcInteraction } from '../../application/player-npc-sessions.js';

export function install($game) {
  // Original statement 457, HTML line 31668
  $game.addInitializer(457, function () {
    $game.initialize(
      '赌徒',
      class 赌徒 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: 'NPC',
            名称: '赌徒',
            图标: entityContent($game).state.render.图标映射.赌徒,
            品质: 3,
            颜色索引: 2,
            能否拾起: false,
            是否正常物品: false,
            效果描述: '花费金币抽取随机物品。',
            数据: { 抽奖费用: 40, ...配置.数据 },
            ...配置,
          });
          markActorInteractionTarget(this);
        }
        尝试互动(actor = null) {
          const delegated = runGamblerNpcInteraction($game, this, actor);
          return delegated;
        }
        使用(actor = null) {
          return this.尝试互动(actor);
        }
      },
    );
  });
}
