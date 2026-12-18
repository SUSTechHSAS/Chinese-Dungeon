import { entityContent } from '../../../application/entity-content-context.js';
import { continueMobilityScope, resolveMobilityScope } from '../../../application/item-mobility.js';
import { registerWeaponMethods } from '../../../application/weapon-domain.js';
import { useChargeItem } from '../../../features/player/item-mobility.js';

/**
 * entities/items/weapons/冲撞牛角
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/冲撞牛角';

export function install($game) {
  // Original statement 388, HTML line 25783
  $game.addInitializer(388, function () {
    $game.initialize(
      '冲撞牛角',
      class 冲撞牛角 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '冲撞牛角',
            图标: entityContent($game).state.render.图标映射.冲撞牛角,
            品质: 5,
            基础攻击力: 15,
            冷却回合: 12,
            攻击范围: 10,
            耐久: 配置?.耐久 || 50,
            强化: 配置?.强化 || false,
            效果描述: '消耗能量，朝怪物最多的方向冲锋，对路径上的敌人造成伤害。',
            攻击目标数: 99,
            不可破坏: 配置?.不可破坏 || false,
            数据: {
              能量消耗: 40,
              ...配置.数据,
            },
          });
        }

        使用(目标怪物列表, 目标路径, 使用者 = undefined) {
          const scope = resolveMobilityScope(this, $game, 'charge');
          if (使用者 === undefined) 使用者 = scope.actor.position;
          return useChargeItem(scope, 使用者);
        }

        static {
          registerWeaponMethods($game, this, {
            使用: (scope, _targets, _paths, user) =>
              useChargeItem(continueMobilityScope(scope, $game, 'charge'), user ?? scope.actor.position),
          });
        }
      },
    );
  });
}
