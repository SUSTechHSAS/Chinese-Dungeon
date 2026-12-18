/**
 * entities/traps/隐形落石陷阱
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
import { triggerRockfallTrapForRuntime } from '../../application/rockfall-trap.js';
export const id = 'entities/traps/隐形落石陷阱';

export function install($game) {
  // Original statement 416, HTML line 28794
  $game.addInitializer(416, function () {
    $game.initialize(
      '隐形落石陷阱',
      class 隐形落石陷阱 extends entityContent($game).types.陷阱基类 {
        constructor(配置 = {}) {
          super({
            名称: '落石陷阱',
            激活后图标: entityContent($game).state.render.图标映射.落石,
            原图标: entityContent($game).state.render.图标映射.落石,
            品质: 2,
            效果描述: '从上方落下巨石造成伤害。',
            数据: {
              伤害: 15 + (配置.强化 ? 10 : 0),
            },
            ...配置,
          });
        }
        触发效果(触发者, actor) {
          return triggerRockfallTrapForRuntime($game, actor, this);
        }
      },
    );
  });
}
