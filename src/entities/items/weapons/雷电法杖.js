import { entityContent } from '../../../application/entity-content-context.js';
import {
  getElementalWandPorts,
  getElementalWandHelperPorts,
  getElementalWandWeaponMethods,
} from '../../../application/elemental-wands.js';
import { registerWeaponMethods } from '../../../application/weapon-domain.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { conductThunderWandLightning, useThunderWand } from '../../../features/items/elemental-wands.js';

/**
 * entities/items/weapons/雷电法杖
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/雷电法杖';

export function install($game) {
  // Original statement 405, HTML line 27561
  $game.addInitializer(405, function () {
    $game.initialize(
      '雷电法杖',
      class 雷电法杖 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '雷电法杖',
            图标: entityContent($game).state.render.图标映射.雷电法杖,
            品质: 4,
            基础攻击力: 15,
            冷却回合: 6,
            攻击范围: 5,
            耐久: 50,
            强化: 配置.强化 || false,
            效果描述: '召唤雷电轰击范围内的敌人。',
            攻击目标数: -1,
            数据: {
              能量消耗: 45 - (配置.强化 ? 10 : 0),
              雷击伤害: 25 + (配置.强化 ? 15 : 0),
            },
            ...配置,
          });
          registerLocalPlayerItemUse($game, this, 雷电法杖.prototype.使用, 'actor-position');
        }

        使用(目标怪物列表, 目标路径, 使用者, actor) {
          return useThunderWand(
            actor,
            this,
            目标怪物列表,
            目标路径,
            使用者,
            getElementalWandPorts($game, actor, this),
          );
        }

        传导雷电(startX, startY, damage, 已处理集合, ports) {
          return conductThunderWandLightning(
            this,
            startX,
            startY,
            damage,
            已处理集合,
            ports || getElementalWandHelperPorts($game, this),
          );
        }
        static {
          registerWeaponMethods($game, this, getElementalWandWeaponMethods($game, '雷电法杖'));
        }
      },
    );
  });
}
