/** entities/npcs/佣兵契约: registrations grouped by their actual responsibility. */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/npcs/佣兵契约';

import { markActorInteractionTarget } from './actor-interaction-target.js';
import { runMercenaryNpcInteraction } from '../../application/player-npc-sessions.js';

export function install($game) {
  // Original statement 458, HTML line 31708
  $game.addInitializer(458, function () {
    $game.initialize(
      '佣兵契约',
      class 佣兵契约 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: 'NPC',
            名称: '佣兵',
            图标: entityContent($game).state.render.图标映射.佣兵,
            品质: 4,
            颜色索引: 1,
            能否拾起: false,
            是否正常物品: false,
            效果描述: '支付金币雇佣强力护卫。',
            ...配置,
            数据: { 雇佣费用: 64 + (配置.强化 ? 32 : 0), ...配置.数据 },
          });
          markActorInteractionTarget(this);
        }
        尝试互动(actor = null) {
          const delegated = runMercenaryNpcInteraction($game, this, actor);
          return delegated;
        }
        使用(actor = null) {
          return this.尝试互动(actor);
        }
      },
    );
  });
}
