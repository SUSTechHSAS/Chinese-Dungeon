import { entityContent } from '../../application/entity-content-context.js';
import { formatArmorTooltip } from '../../ui/items/armor-tooltip.js';
import { resolveArmorContext } from '../../application/armor-domain.js';
import {
  calculateArmorDefense,
  defendWithArmor,
  getArmorDurabilityCost,
  getArmorReflection,
} from '../../features/combat/armor-defense.js';

/**
 * entities/base/防御装备类
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/base/防御装备类';

export function install($game) {
  // Original statement 330, HTML line 20344
  $game.addInitializer(330, function () {
    $game.initialize(
      '防御装备类',
      class 防御装备类 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '防御装备',
            名称: 配置.名称 || '护甲模板',
            图标: 配置.图标 || '🛡️',
            品质: 配置.品质 || 2,
            颜色索引: 配置.品质 - 1 || 1,
            最大堆叠数量: 1,
            堆叠数量: 配置.堆叠数量 || 1,
            效果描述: 配置.效果描述 || null,
            强化: 配置.强化 || false,
            ...配置,
            数据: {
              防御力: 配置.防御力 || 1,
              耐久: 配置.耐久 || 100,
              原耐久: 配置.耐久 || 100,
              不可破坏: 配置.不可破坏 || false,
              附魔: 配置.附魔 || [],
              fusedBuffs: 配置.fusedBuffs || [],
              ...配置.数据,
            },
          });
        }
        get 最终防御力() {
          return calculateArmorDefense(this, resolveArmorContext(this, $game).ports.data);
        }
        get 耐久消耗() {
          return getArmorDurabilityCost(this);
        }
        get 反伤() {
          return getArmorReflection(this);
        }

        当被攻击(原始攻击力, 来源 = null) {
          return defendWithArmor(this, 原始攻击力, 来源, resolveArmorContext(this, $game));
        }

        获取提示() {
          return formatArmorTooltip(this, () => super.获取提示());
        }
        使用() {
          const {
            actor,
            ports: { effects },
          } = resolveArmorContext(this, $game);
          effects.getNotify(actor).call(void 0, '装备不能被主动使用！', '错误');
          return false;
        }
      },
    );
  });
}
