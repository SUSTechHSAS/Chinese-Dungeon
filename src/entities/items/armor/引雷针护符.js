import { entityContent } from '../../../application/entity-content-context.js';
import {
  getLightningPendantTooltipForRuntime,
  resolveArmorContext,
} from '../../../application/armor-domain.js';
import { absorbArmorLightning, removeArmorCharge } from '../../../features/combat/armor-special-effects.js';

/**
 * entities/items/armor/引雷针护符
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/armor/引雷针护符';

export function install($game) {
  // Original statement 357, HTML line 22479
  $game.addInitializer(357, function () {
    $game.initialize(
      '引雷针护符',
      class 引雷针护符 extends entityContent($game).types.防御装备类 {
        constructor(配置 = {}) {
          super({
            名称: '引雷针护符',
            图标: entityContent($game).state.render.图标映射.引雷针护符,
            品质: 2,
            颜色索引: 3,
            防御力: 1,
            耐久: 配置.耐久 || 35 + (配置.强化 ? 10 : 0),
            原耐久: 配置.原耐久 || 35 + (配置.强化 ? 10 : 0),
            强化: 配置.强化 || false,
            不可破坏: false,
            效果描述: '拦截落雷，可能获得充能或恢复能量。',
            数据: {
              充能概率: 0.6 + (配置.强化 ? 0.15 : 0),
              充能持续时间: 3 + (配置.强化 ? 2 : 0),
              充能攻击加成值: 2 + (配置.强化 ? 2 : 0),
              能量恢复量: 15 + (配置.强化 ? 15 : 0),
            },
            ...配置,
          });
        }

        当被攻击(原始攻击力, 来源 = null) {
          const scope = resolveArmorContext(this, $game);
          if (来源 === '雷暴' && this.自定义数据.get('耐久') > 0) {
            super.当被攻击(原始攻击力, 来源);
            return absorbArmorLightning(this, scope);
          }
          return super.当被攻击(原始攻击力, 来源);
        }
        应用效果() {
          return;
        }
        移除效果() {
          return removeArmorCharge(this, resolveArmorContext(this, $game));
        }

        获取提示() {
          return getLightningPendantTooltipForRuntime($game, this, () => super.获取提示());
        }
      },
    );
  });
}
