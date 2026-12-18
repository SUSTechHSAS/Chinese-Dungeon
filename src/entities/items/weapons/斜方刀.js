import { entityContent } from '../../../application/entity-content-context.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { useDiagonalSwordForRuntime } from '../../../application/diagonal-sword.js';
import { registerWeaponMethods } from '../../../application/weapon-domain.js';
import { getDiagonalSwordWeaponMethods } from '../../../features/combat/diagonal-sword.js';

/**
 * entities/items/weapons/斜方刀
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/斜方刀';

export function install($game) {
  // Original statement 453, HTML line 31245
  $game.addInitializer(453, function () {
    $game.initialize(
      '斜方刀',
      class 斜方刀 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '斜方刀',
            图标: entityContent($game).state.render.图标映射.斜方刀,
            品质: 2,
            基础攻击力: 5,
            冷却回合: 3,
            攻击范围: 4,
            耐久: 配置?.耐久 || 60,
            强化: 配置?.强化 || false,
            效果描述: '向四个斜向挥出刀光，对路径上2格内的敌人造成伤害。',
            攻击目标数: 8,
            不可破坏: 配置?.不可破坏 || false,
            附魔: 配置?.数据?.附魔 || [],
            数据: {
              ...配置.数据,
            },
          });
          registerLocalPlayerItemUse($game, this, 斜方刀.prototype.使用, 'actor-position');
        }

        使用(目标怪物列表, 目标路径, 使用者 = undefined, actor) {
          return useDiagonalSwordForRuntime($game, this, actor, 使用者);
        }
        static {
          registerWeaponMethods($game, this, getDiagonalSwordWeaponMethods());
        }
      },
    );
  });
}
