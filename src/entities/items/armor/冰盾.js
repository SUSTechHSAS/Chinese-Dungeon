import { entityContent } from '../../../application/entity-content-context.js';
import { resolveArmorContext } from '../../../application/armor-domain.js';
import { freezeArmorAttacker } from '../../../features/combat/armor-defense.js';

/**
 * entities/items/armor/冰盾
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/armor/冰盾';

export function install($game) {
  // Original statement 447, HTML line 30633
  $game.addInitializer(447, function () {
    $game.initialize(
      '冰盾',
      class 冰盾 extends entityContent($game).types.防御装备类 {
        constructor(配置) {
          super({
            名称: '冰盾',
            图标: entityContent($game).state.render.图标映射.冰盾,
            效果描述: `受击时有 ${(0.8 * 100).toFixed(0)}% 概率冻结攻击者 ${3} 回合。`,
            品质: 3,
            强化: 配置.强化 || false,
            防御力: 2,
            耐久: 配置.耐久 || 100,
            不可破坏: 配置.不可破坏 || false,
            数据: {
              冻结概率: 0.8,
              冻结回合: 3,
            },
          });
        }

        当被攻击(原始攻击力, 来源 = null) {
          const 最终伤害 = super.当被攻击(原始攻击力, 来源);
          freezeArmorAttacker(this, 来源, resolveArmorContext(this, $game));
          return 最终伤害;
        }
        获取提示() {
          return super.获取提示();
        }
      },
    );
  });
}
