import { entityContent } from '../../../application/entity-content-context.js';
import { getMeteorStaffPorts, useMeteorStaffWithScope } from '../../../application/mage-staves.js';
import { registerWeaponMethods } from '../../../application/weapon-domain.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { useMeteorStaff } from '../../../features/items/mage-staves.js';

/**
 * entities/items/weapons/陨石法杖
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/陨石法杖';

export function install($game) {
  // Original statement 440, HTML line 30293
  $game.addInitializer(440, function () {
    $game.initialize(
      '陨石法杖',
      class 陨石法杖 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '陨石法杖',
            图标: entityContent($game).state.render.图标映射.陨石法杖,
            品质: 4,
            基础攻击力: 15 + (配置.强化 ? 10 : 0),
            冷却回合: 14 - (配置.强化 ? 2 : 0),
            攻击范围: 4,
            耐久: 配置?.耐久 || 40,
            强化: 配置?.强化 || false,
            效果描述: '召唤数颗小型陨石轰击附近的敌人。',
            数据: {
              陨石数量: 3 + (配置.强化 ? 2 : 0),
              爆炸范围: 2,
            },
            ...配置,
          });
          registerLocalPlayerItemUse($game, this, 陨石法杖.prototype.使用, 'actor-position');
        }

        使用(目标怪物列表, 目标路径, 使用者, actor) {
          return useMeteorStaff(
            actor,
            this,
            目标怪物列表,
            目标路径,
            使用者,
            getMeteorStaffPorts($game, actor, this),
          );
        }

        static {
          registerWeaponMethods($game, this, {
            使用: (scope, targets, paths, user) =>
              useMeteorStaffWithScope($game, scope, targets, paths, user),
          });
        }
      },
    );
  });
}
