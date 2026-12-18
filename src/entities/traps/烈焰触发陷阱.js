import { entityContent } from '../../application/entity-content-context.js';
import { triggerIgniteTrap } from '../../application/trap-trigger-effects.js';

/**
 * entities/traps/烈焰触发陷阱
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/traps/烈焰触发陷阱';

export function install($game) {
  // Original statement 421, HTML line 28958
  $game.addInitializer(421, function () {
    $game.initialize(
      '烈焰触发陷阱',
      class 烈焰触发陷阱 extends entityContent($game).types.陷阱基类 {
        constructor(配置 = {}) {
          super({
            名称: '烈焰陷阱',
            激活后图标: entityContent($game).state.render.图标映射.烈焰陷阱,
            原图标: entityContent($game).state.render.图标映射.烈焰陷阱,
            品质: 4,
            效果描述: '一个高温的符文，触发后会引燃整个房间。',
            数据: {
              引燃比例: 0.4 + (配置.强化 ? 0.2 : 0),
            },
            ...配置,
          });
        }
        触发效果(触发者, actor) {
          return triggerIgniteTrap($game, actor, this);
        }
      },
    );
  });
}
