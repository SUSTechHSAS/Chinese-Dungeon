import { entityContent } from '../../application/entity-content-context.js';
import { triggerSummonTrap } from '../../application/trap-trigger-effects.js';

/**
 * entities/traps/召唤怪物陷阱
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/traps/召唤怪物陷阱';

export function install($game) {
  // Original statement 420, HTML line 28912
  $game.addInitializer(420, function () {
    $game.initialize(
      '召唤怪物陷阱',
      class 召唤怪物陷阱 extends entityContent($game).types.陷阱基类 {
        constructor(配置 = {}) {
          super({
            名称: '召唤陷阱',
            激活后图标: entityContent($game).state.render.图标映射.召唤陷阱,
            原图标: entityContent($game).state.render.图标映射.召唤陷阱,
            品质: 3,
            效果描述: '一个不稳定的魔法阵，会召唤出地牢生物。',
            数据: {
              召唤数量: 配置.召唤数量 || 3 + (配置.强化 ? 3 : 0),
              怪物层级:
                配置.怪物层级 || entityContent($game).state.world.当前层数 === -1
                  ? 3
                  : entityContent($game).state.world.当前层数,
            },
            ...配置,
          });
        }
        触发效果(触发者, actor) {
          return triggerSummonTrap($game, actor, this);
        }
      },
    );
  });
}
