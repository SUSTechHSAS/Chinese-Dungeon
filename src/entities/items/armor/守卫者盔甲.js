/**
 * entities/items/armor/守卫者盔甲
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/armor/守卫者盔甲';

export function install($game) {
  // Original statement 384, HTML line 25697
  $game.addInitializer(384, function () {
    $game.initialize(
      '守卫者盔甲',
      class 守卫者盔甲 extends entityContent($game).types.防御装备类 {
        constructor(配置) {
          super({
            名称: '守卫者盔甲',
            图标: entityContent($game).state.render.图标映射.守卫者盔甲,
            品质: 4,
            防御力: 0,
            效果描述: `提供 ${配置?.强化 ? '10%' : '5%'} 的伤害减免，可叠加，最高85%。`,
            耐久: 配置?.耐久 || 200,
            强化: 配置?.强化 || false,
            ...配置,
          });
        }
      },
    );
  });
}
