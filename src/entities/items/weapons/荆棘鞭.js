import { entityContent } from '../../../application/entity-content-context.js';
import { registerWeaponMethods, resolveWeaponScope } from '../../../application/weapon-domain.js';
import { findWhipLanding, useThornWhip } from '../../../features/combat/thorn-whip.js';
import { triggerWhipEnchantments } from '../../../features/enchantments/weapon-fire.js';
import { formatSpecialWeaponTooltip } from '../../../ui/items/weapon-presentation.js';

/**
 * entities/items/weapons/荆棘鞭
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/荆棘鞭';

export function install($game) {
  // Original statement 379, HTML line 24468
  $game.addInitializer(379, function () {
    $game.initialize(
      '荆棘鞭',
      class 荆棘鞭 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '荆棘鞭',
            图标: entityContent($game).state.render.图标映射.荆棘鞭,
            品质: 1,
            基础攻击力: 2,
            冷却回合: 3,
            攻击范围: 2,
            耐久: 配置?.耐久 || 70,
            强化: 配置?.强化 || false,
            效果描述: '甩出长鞭，将近处的单个敌人直线甩飞并造成少量伤害。',
            攻击目标数: 1,
            不可破坏: 配置?.不可破坏 || false,
            附魔: 配置?.数据?.附魔 || [],
            ...配置,
            数据: {
              甩飞距离: 3 + (配置?.强化 ? 1 : 0),
              ...配置.数据,
            },
          });
        }

        计算最大甩飞距离(起始X, 起始Y, 方向DX, 方向DY, 最大距离) {
          return findWhipLanding(resolveWeaponScope(this, $game), 起始X, 起始Y, 方向DX, 方向DY, 最大距离);
        }

        使用(目标怪物列表, 目标路径, 使用者 = undefined) {
          return useThornWhip(resolveWeaponScope(this, $game), 目标怪物列表, 使用者);
        }

        触发通用附魔(目标怪物列表) {
          triggerWhipEnchantments(resolveWeaponScope(this, $game), 目标怪物列表);
        }

        获取提示() {
          return formatSpecialWeaponTooltip(
            this,
            () => super.获取提示(),
            (item) => [`甩飞距离：${item.自定义数据.get('甩飞距离')} 格`],
          );
        }

        static {
          registerWeaponMethods($game, this, {
            计算最大甩飞距离: findWhipLanding,
            使用: (scope, targets, _paths, user) => useThornWhip(scope, targets, user),
            触发通用附魔: triggerWhipEnchantments,
          });
        }
      },
    );
  });
}
