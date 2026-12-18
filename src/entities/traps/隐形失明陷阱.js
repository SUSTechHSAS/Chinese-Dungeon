/**
 * entities/traps/隐形失明陷阱
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
import { triggerBlindnessTrapForRuntime } from '../../application/blindness-trap.js';
export const id = 'entities/traps/隐形失明陷阱';

export function install($game) {
  // Original statement 419, HTML line 28889
  $game.addInitializer(419, function () {
    $game.initialize(
      '隐形失明陷阱',
      class 隐形失明陷阱 extends entityContent($game).types.陷阱基类 {
        constructor(配置 = {}) {
          super({
            名称: '失明陷阱',
            激活后图标: entityContent($game).state.render.图标映射.失明,
            原图标: entityContent($game).state.render.图标映射.失明,
            品质: 3,
            效果描述: '触发后会暂时剥夺你的视野。',
            数据: {
              失明持续: 15 + (配置.强化 ? 10 : 0),
            },
            ...配置,
          });
        }
        触发效果(触发者, actor) {
          return triggerBlindnessTrapForRuntime($game, actor, this);
        }
      },
    );
  });
}
