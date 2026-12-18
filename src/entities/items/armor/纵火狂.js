/**
 * entities/items/armor/纵火狂
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/armor/纵火狂';

export function install($game) {
  // Original statement 448, HTML line 30678
  $game.addInitializer(448, function () {
    $game.initialize(
      '纵火狂',
      class 纵火狂 extends entityContent($game).types.防御装备类 {
        constructor(配置 = {}) {
          super({
            名称: '纵火狂',
            图标: entityContent($game).state.render.图标映射.纵火狂,
            品质: 3,
            颜色索引: 2,
            效果描述: '免疫爆炸伤害，并将爆炸伤害转化为生命值。',
            耐久: 配置.耐久 || 50,
            强化: 配置.强化 || false,
            防御力: 0,
            ...配置,
          });
        }
      },
    );
  });
}
