import { entityContent } from '../../../application/entity-content-context.js';
import { resolveArmorContext } from '../../../application/armor-domain.js';
import { applyPsionicDefense } from '../../../features/combat/armor-defense.js';
import { formatPsionicShieldTooltip } from '../../../ui/items/armor-tooltips.js';

/**
 * entities/items/armor/灵能盾牌
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/armor/灵能盾牌';

export function install($game) {
  // Original statement 475, HTML line 32805
  $game.addInitializer(475, function () {
    $game.initialize(
      '灵能盾牌',
      class 灵能盾牌 extends entityContent($game).types.防御装备类 {
        constructor(配置 = {}) {
          super({
            名称: '灵能盾牌',
            图标: entityContent($game).state.render.图标映射.灵能盾牌,
            品质: 3,
            颜色索引: 4,
            防御力: 1 + (配置.强化 ? 1 : 0),
            耐久: 配置.耐久 || 80 + (配置.强化 ? 40 : 0),
            原耐久: 配置.原耐久 || 80 + (配置.强化 ? 40 : 0),
            强化: 配置.强化 || false,
            效果描述: '受击时概率恢复能量或闪避攻击。',
            不可破坏: 配置.不可破坏 || false,
            附魔: 配置.附魔 || [],
            数据: {
              能量恢复概率: 0.25 + (配置.强化 ? 0.1 : 0),
              能量恢复量: 10 + (配置.强化 ? 5 : 0),
              闪避触发概率: 0.15 + (配置.强化 ? 0.1 : 0),
            },
            ...配置,
          });
        }

        当被攻击(原始攻击力, 来源 = null) {
          let 剩余伤害 = super.当被攻击(原始攻击力, 来源);
          return applyPsionicDefense(this, 剩余伤害, 来源, resolveArmorContext(this, $game));
        }

        获取提示() {
          return formatPsionicShieldTooltip(this, () => super.获取提示());
        }
      },
    );
  });
}
