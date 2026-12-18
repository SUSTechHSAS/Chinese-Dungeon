import { entityContent } from '../../../application/entity-content-context.js';
import { registerWeaponMethods, resolveWeaponScope } from '../../../application/weapon-domain.js';
import { useFlamethrower } from '../../../features/combat/flamethrower.js';

/**
 * entities/items/weapons/喷火枪
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/喷火枪';

export function install($game) {
  // Original statement 452, HTML line 30989
  $game.addInitializer(452, function () {
    $game.initialize(
      '喷火枪',
      class 喷火枪 extends entityContent($game).types.武器类 {
        constructor(配置) {
          super({
            名称: '喷火枪',
            图标: entityContent($game).state.render.图标映射.喷火枪,
            品质: 2,
            基础攻击力: 4,
            冷却回合: 4,
            攻击范围: 2,
            耐久: 配置?.耐久 || 100,
            强化: 配置?.强化 || false,
            效果描述:
              '向四个方向喷射火焰，对距离3格的直线敌人造成范围伤害，并能点燃荆棘丛。强化后可在水中使用，并将攻击范围内的水蒸发为烟雾。',
            攻击目标数: 1,
            不可破坏: 配置?.不可破坏 || false,
            附魔: 配置?.数据?.附魔 || [],
            数据: {
              火焰范围: 2,
            },
          });
        }

        使用(目标怪物, 路径, 使用者 = undefined) {
          return useFlamethrower(resolveWeaponScope(this, $game), 目标怪物, 使用者);
        }

        static {
          registerWeaponMethods($game, this, {
            使用: (scope, targets, _paths, user) => useFlamethrower(scope, targets, user),
          });
        }
      },
    );
  });
}
