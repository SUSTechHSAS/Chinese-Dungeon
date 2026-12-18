import { entityContent } from '../../../application/entity-content-context.js';
import { registerWeaponMethods, resolveWeaponScope } from '../../../application/weapon-domain.js';
import { useMagnetWithScope } from '../../../application/magnet.js';
import { formatMagnetTooltip } from '../../../ui/items/magnet-tooltip.js';

/**
 * entities/items/weapons/磁铁
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/磁铁';

export function install($game) {
  // Original statement 414, HTML line 28557
  $game.addInitializer(414, function () {
    $game.initialize(
      '磁铁',
      class 磁铁 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '磁铁',
            图标: entityContent($game).state.render.图标映射.磁铁,
            品质: 3,
            颜色索引: 2,
            效果描述: '吸取周围3x3范围内的可拾取物品。',
            基础攻击力: 0,
            冷却回合: 4,
            攻击范围: 0,
            攻击目标数: 0,
            耐久: 配置?.耐久 || 40,
            原耐久: 配置?.耐久 || 40,
            强化: 配置?.强化 || false,
            数据: {
              能量消耗: 25 - (配置.强化 ? 10 : 0),
              吸取范围: 3,
            },
            ...配置,
          });
          if (this.强化) {
            this.自定义数据.set('吸取范围', 5);
            this.效果描述 = '吸取周围5x5范围内的可拾取物品。';
          }
        }

        使用(目标怪物列表, 目标路径, 使用者 = undefined) {
          return useMagnetWithScope(
            $game,
            resolveWeaponScope(this, $game, ['getSetTimeout']),
            目标怪物列表,
            使用者,
          );
        }

        static {
          registerWeaponMethods($game, this, {
            使用: (scope, targets, _paths, user) => useMagnetWithScope($game, scope, targets, user),
          });
        }

        获取提示() {
          return formatMagnetTooltip(this);
        }
      },
    );
  });
}
