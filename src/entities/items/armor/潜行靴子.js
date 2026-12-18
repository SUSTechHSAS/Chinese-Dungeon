/**
 * entities/items/armor/潜行靴子
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/armor/潜行靴子';

export function install($game) {
  // Original statement 468, HTML line 32297
  $game.addInitializer(468, function () {
    $game.initialize(
      '潜行靴子',
      class 潜行靴子 extends entityContent($game).types.防御装备类 {
        constructor(配置 = {}) {
          super({
            名称: '潜行靴子',
            图标: entityContent($game).state.render.图标映射.潜行靴子,
            品质: 3,
            防御力: 1,
            效果描述: '装备后，只有在敌人视线内才会被追踪。',
            耐久: 配置.耐久 || 120,
            强化: 配置.强化 || false,
          });
        }
      },
    );
  });
}
