/**
 * entities/items/weapons/嗜血战斧
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/weapons/嗜血战斧';

export function install($game) {
  // Original statement 470, HTML line 32426
  $game.addInitializer(470, function () {
    $game.initialize(
      '嗜血战斧',
      class 嗜血战斧 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '嗜血战斧',
            图标: entityContent($game).state.render.图标映射.嗜血战斧,
            品质: 4,
            基础攻击力: 12 + (配置.强化 ? 8 : 0),
            冷却回合: 4,
            攻击范围: 2,
            耐久: 配置?.耐久 || 80,
            强化: 配置?.强化 || false,
            效果描述: '一把沉重而锋利的战斧，可以劈开坚固的护甲。',
            ...配置,
          });
        }
      },
    );
  });
}
