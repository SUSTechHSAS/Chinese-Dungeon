/**
 * entities/monsters/米诺陶
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
import {
  attackMinotaur,
  breatheFire,
  chargeMinotaur,
  chooseMinotaurTarget,
  initializeMinotaurSkillCooldowns,
  moveMinotaur,
  raiseOddWall,
  sprayPoison,
  stompWar,
  updateMinotaurSkillCooldown,
} from '../../features/monsters/minotaur.js';
import { getLocalMonsterMinotaurPorts } from '../../application/monster-minotaur.js';
import { damageLocalMinotaur } from '../../application/monster-minotaur-damage.js';
import { getLocalMinotaurNavigationPorts } from '../../application/monster-minotaur-navigation.js';
import {
  calculateMinotaurPath,
  calculateMinotaurTargetPath,
  isMinotaurPositionLegal,
  planMinotaurPath,
} from '../../features/monsters/minotaur-navigation.js';
export const id = 'entities/monsters/米诺陶';

export function install($game) {
  // Original statement 323, HTML line 18289
  $game.addInitializer(323, function () {
    $game.initialize(
      '米诺陶',
      class 米诺陶 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.米诺陶,
            类型: '米诺陶',
            基础生命值: 100 + (配置.强化 ? 150 : 0),
            基础攻击力: 6 + (配置.强化 ? 5 : 0),
            移动率: 0.9,
            掉落概率: 1.0,
            基础攻击范围: 1,
            跟踪距离: 1000,
            基础移动距离: 1,
            攻击冷却: 1,
            残血逃跑: false,
            ...配置,
          });
          this.技能冷却 = {
            高速冲撞: 12,
            喷火: 5,
            喷射毒液: 10,
            战争践踏: 8,
            异墙凸起: 12,
          };
          this.技能冷却剩余 = initializeMinotaurSkillCooldowns(() =>
            entityContent($game).state.game.prng.call(void 0),
          );
        }
        计算路径(目标X, 目标Y) {
          return calculateMinotaurPath(this, 目标X, 目标Y, getLocalMinotaurNavigationPorts($game));
        }

        计算目标路径(x, y) {
          return calculateMinotaurTargetPath(this, x, y);
        }

        更新技能冷却(actor) {
          return updateMinotaurSkillCooldown(actor, this, getLocalMonsterMinotaurPorts($game));
        }

        受伤(伤害, 来源 = null) {
          return damageLocalMinotaur($game, this, 伤害, 来源);
        }

        选择目标(actor) {
          return chooseMinotaurTarget(actor, this, getLocalMonsterMinotaurPorts($game));
        }

        尝试移动(actor) {
          return moveMinotaur(actor, this, getLocalMonsterMinotaurPorts($game), () => super.尝试移动(actor));
        }

        尝试攻击(actor) {
          return attackMinotaur(actor, this, getLocalMonsterMinotaurPorts($game), () =>
            super.尝试攻击(actor),
          );
        }

        高速冲撞(actor) {
          return chargeMinotaur(actor, this, getLocalMonsterMinotaurPorts($game));
        }

        喷火(actor) {
          return breatheFire(actor, this, getLocalMonsterMinotaurPorts($game));
        }

        喷射毒液(actor) {
          return sprayPoison(actor, this, getLocalMonsterMinotaurPorts($game));
        }

        战争践踏(actor) {
          return stompWar(actor, this, getLocalMonsterMinotaurPorts($game));
        }

        异墙凸起(actor) {
          return raiseOddWall(actor, this, getLocalMonsterMinotaurPorts($game));
        }

        规划移动路径() {
          return planMinotaurPath(this, getLocalMinotaurNavigationPorts($game));
        }

        位置合法(x, y, 忽略怪物 = false) {
          return isMinotaurPositionLegal(this, x, y, 忽略怪物, getLocalMinotaurNavigationPorts($game));
        }
      },
    );
  });
}
