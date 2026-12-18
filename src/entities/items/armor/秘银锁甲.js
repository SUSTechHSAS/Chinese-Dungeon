/**
 * entities/items/armor/秘银锁甲
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/armor/秘银锁甲';

export function install($game) {
  // Original statement 443, HTML line 30565
  $game.addInitializer(443, function () {
    $game.initialize(
      '秘银锁甲',
      class 秘银锁甲 extends entityContent($game).types.防御装备类 {
        constructor(配置) {
          super({
            名称: '秘银锁甲',
            图标: entityContent($game).state.render.图标映射.秘银锁甲,
            品质: 3,
            防御力: 3,
            效果描述: '轻盈而坚固的锁甲。',
            耐久: 配置.耐久 || 150,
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
