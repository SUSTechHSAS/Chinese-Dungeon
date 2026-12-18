/**
 * entities/items/weapons/钢制长剑
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/weapons/钢制长剑';

export function install($game) {
  // Original statement 385, HTML line 25711
  $game.addInitializer(385, function () {
    $game.initialize(
      '钢制长剑',
      class 钢制长剑 extends entityContent($game).types.武器类 {
        constructor(配置) {
          super({
            名称: '钢制长剑',
            图标: entityContent($game).state.render.图标映射.钢制长剑,
            基础攻击力: 6,
            冷却回合: 2,
            攻击范围: 2,
            效果描述: '一把标准的钢剑。',
            耐久: 配置.耐久 || 50,
            强化: 配置.强化 || false,
            不可破坏: 配置.不可破坏 || false,
          });
        }
        获取提示() {
          return super.获取提示();
        }
      },
    );
  });
}
