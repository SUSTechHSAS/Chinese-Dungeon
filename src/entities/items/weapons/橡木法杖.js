/**
 * entities/items/weapons/橡木法杖
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/weapons/橡木法杖';

export function install($game) {
  // Original statement 386, HTML line 25730
  $game.addInitializer(386, function () {
    $game.initialize(
      '橡木法杖',
      class 橡木法杖 extends entityContent($game).types.武器类 {
        constructor(配置) {
          super({
            名称: '橡木法杖',
            图标: entityContent($game).state.render.图标映射.橡木法杖,
            品质: 3,
            基础攻击力: 8,
            攻击范围: 5,
            冷却回合: 3,
            攻击目标数: 5,
            效果描述: '发射魔法弹攻击多个目标。',
            耐久: 配置.耐久 || 40,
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
