/**
 * entities/items/armor/锅盖
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/armor/锅盖';

export function install($game) {
  // Original statement 446, HTML line 30615
  $game.addInitializer(446, function () {
    $game.initialize(
      '锅盖',
      class 锅盖 extends entityContent($game).types.防御装备类 {
        constructor(配置) {
          super({
            名称: '锅盖',
            图标: entityContent($game).state.render.图标映射.锅盖,
            品质: 2,
            强化: 配置.强化 || false,
            防御力: 2,
            效果描述: '笨重的锅盖，似乎可以用于防御。',
            耐久: 配置.耐久 || 150,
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
