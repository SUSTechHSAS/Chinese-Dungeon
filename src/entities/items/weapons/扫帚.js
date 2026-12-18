import { entityContent } from '../../../application/entity-content-context.js';
import { findNearestBroomMonsterForRuntime, useBroomForRuntime } from '../../../application/broom.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { registerWeaponMethods } from '../../../application/weapon-domain.js';
import { getBroomWeaponMethods } from '../../../features/combat/broom.js';

/**
 * entities/items/weapons/扫帚
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/扫帚';

export function install($game) {
  // Original statement 331, HTML line 20596
  $game.addInitializer(331, function () {
    $game.initialize(
      '扫帚',
      class 扫帚 extends entityContent($game).types.武器类 {
        static {
          registerWeaponMethods($game, this, getBroomWeaponMethods());
        }
        constructor(配置 = {}) {
          super({
            名称: '扫帚',
            图标: entityContent($game).state.render.图标映射.扫帚,
            品质: 2,
            基础攻击力: 8,
            冷却回合: 4,
            攻击范围: 3,
            耐久: 配置?.耐久 || 70,
            强化: 配置?.强化 || false,
            效果描述: '扫除面前扇形区域的敌人和蛛网。',
            攻击目标数: 99,
            ...配置,
          });
          registerLocalPlayerItemUse($game, this, 扫帚.prototype.使用, 'actor-position');
        }

        寻找最近的可攻击怪物(使用者, actor) {
          return findNearestBroomMonsterForRuntime($game, actor, this, 使用者);
        }

        使用(目标怪物列表, 目标路径, 使用者, actor) {
          return useBroomForRuntime(
            $game,
            actor,
            this,
            目标怪物列表,
            目标路径,
            使用者,
            () => this.寻找最近的可攻击怪物,
          );
        }
      },
    );
  });
}
