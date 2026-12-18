/**
 * entities/items/armor/防化服
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/armor/防化服';

export function install($game) {
  // Original statement 444, HTML line 30582
  $game.addInitializer(444, function () {
    $game.initialize(
      '防化服',
      class 防化服 extends entityContent($game).types.防御装备类 {
        constructor(配置 = {}) {
          super({
            名称: '防化服',
            图标: entityContent($game).state.render.图标映射.防化服,
            品质: 3,
            颜色索引: 2,
            防御力: 1,
            效果描述: '免疫药水弹爆炸和药水水域产生的药水效果。',
            耐久: 配置.耐久 || 100,
            强化: 配置.强化 || false,
            ...配置,
          });
        }
      },
    );
  });
}
