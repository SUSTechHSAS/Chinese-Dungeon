/**
 * entities/traps/隐形地刺陷阱
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
import { triggerSpikeTrapForRuntime } from '../../application/spike-trap.js';
export const id = 'entities/traps/隐形地刺陷阱';

export function install($game) {
  // Original statement 417, HTML line 28813
  $game.addInitializer(417, function () {
    $game.initialize(
      '隐形地刺陷阱',
      class 隐形地刺陷阱 extends entityContent($game).types.陷阱基类 {
        constructor(配置 = {}) {
          super({
            名称: '地刺陷阱',
            激活后图标: entityContent($game).state.render.图标映射.地刺,
            原图标: entityContent($game).state.render.图标映射.地刺,
            品质: 2,
            效果描述: '锋利的地刺从地面穿出，造成伤害并使你减速。',
            数据: {
              伤害: 10 + (配置.强化 ? 5 : 0),
              减速回合: 3 + (配置.强化 ? 2 : 0),
            },
            ...配置,
          });
        }
        触发效果(触发者, actor) {
          return triggerSpikeTrapForRuntime($game, actor, this);
        }
      },
    );
  });
}
