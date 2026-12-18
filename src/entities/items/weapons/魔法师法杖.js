/**
 * entities/items/weapons/魔法师法杖
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/weapons/魔法师法杖';

export function install($game) {
  // Original statement 502, HTML line 35093
  $game.addInitializer(502, function () {
    $game.initialize(
      '魔法师法杖',
      class 魔法师法杖 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '魔法师法杖',
            图标: entityContent($game).state.render.图标映射.魔法师法杖,
            品质: 5,
            基础攻击力: 10,
            冷却回合: 6,
            攻击范围: 5,
            耐久: 120,
            效果描述: '释放大魔法师的经典法术，攻击模式随机。',
            不可破坏: false,
            ...配置,
          });
          registerLocalPlayerItemUse($game, this, 魔法师法杖.prototype.使用, 'actor-position');
        }
        使用(目标怪物, 路径, 使用者, actor) {
          return useWizardStaff(actor, this, 目标怪物, 路径, 使用者, getWizardStaffPorts($game, actor, this));
        }

        普通攻击(使用者, actor) {
          return attackWithWizardStaff(actor, this, 使用者, getWizardStaffPorts($game, actor, this));
        }

        static {
          registerWeaponMethods($game, this, {
            使用: (scope, targets, paths, user) =>
              useWizardStaffWithScope($game, scope, targets, paths, user),
            普通攻击: (scope, user) => attackWithWizardStaffScope($game, scope, user),
          });
        }
      },
    );
  });
}
import {
  getWizardStaffPorts,
  useWizardStaffWithScope,
  attackWithWizardStaffScope,
} from '../../../application/mage-staves.js';
import { registerWeaponMethods } from '../../../application/weapon-domain.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { attackWithWizardStaff, useWizardStaff } from '../../../features/items/mage-staves.js';
