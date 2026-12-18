/**
 * entities/items/armor/钢制板甲
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/armor/钢制板甲';

export function install($game) {
  // Original statement 445, HTML line 30597
  $game.addInitializer(445, function () {
    $game.initialize(
      '钢制板甲',
      class 钢制板甲 extends entityContent($game).types.防御装备类 {
        constructor(配置) {
          super({
            名称: '钢制板甲',
            图标: entityContent($game).state.render.图标映射.钢制板甲,
            品质: 2,
            强化: 配置.强化 || false,
            防御力: 1,
            效果描述: '沉重的钢制板甲，提供基础防护。',
            耐久: 配置.耐久 || 200,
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
