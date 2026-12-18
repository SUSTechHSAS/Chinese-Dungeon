/**
 * entities/items/weapons/死灵法杖
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import {
  useNecromancerStaffForRuntime,
  useNecromancerStaffWithScope,
} from '../../../application/necromancer-staff.js';
import { registerWeaponMethods } from '../../../application/weapon-domain.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
export const id = 'entities/items/weapons/死灵法杖';

export function install($game) {
  // Original statement 351, HTML line 21738
  $game.addInitializer(351, function () {
    $game.initialize(
      '死灵法杖',
      class 死灵法杖 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '死灵法杖',
            图标: entityContent($game).state.render.图标映射.死灵法杖,
            品质: 4,
            基础攻击力: 1,
            冷却回合: 8,
            攻击范围: 10,
            耐久: 50,
            效果描述: '召唤一个骷髅仆从为你作战，仆从会在一定回合后消散。',
            ...配置,
            数据: {
              最大仆从数: 5 + (配置.强化 ? 5 : 0),
              ...配置.数据,
            },
          });
          registerLocalPlayerItemUse($game, this, 死灵法杖.prototype.使用, 'default');
        }

        使用(目标怪物列表, 目标路径, 使用者) {
          return useNecromancerStaffForRuntime($game, this, 使用者);
        }

        static {
          registerWeaponMethods($game, this, {
            使用: (scope, targets, paths, user) =>
              useNecromancerStaffWithScope($game, scope, targets, paths, user),
          });
        }
      },
    );
  });
}
