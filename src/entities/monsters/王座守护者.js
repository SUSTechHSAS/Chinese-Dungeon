import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterTargetingScope } from '../../application/monster-targeting.js';
import { getLocalMonsterThronePorts } from '../../application/monster-throne-guardian.js';
import { getWorldThroneDamageActor, runWorldThroneAction } from '../../application/world-final-ending.js';
import { damageThroneGuardian } from '../../features/monsters/throne-guardian-damage.js';
import { moveThroneGuardian } from '../../features/monsters/throne-guardian-movement.js';
import {
  collapseThrone,
  chaosTouch,
  tripleThroneStrike,
  thronePulse,
} from '../../features/monsters/throne-guardian-combat.js';
import {
  becomeChaosAvatar,
  chaosStorm,
  createChaosRifts,
  endlessEcho,
} from '../../features/monsters/throne-guardian-chaos.js';
import {
  holyLightBarrage,
  spiralHolyLight,
  crossJudgment,
} from '../../features/monsters/throne-guardian-projectiles.js';
import {
  attackThroneGuardian,
  forceRandomThroneSkill,
  runThroneGuardianPhaseOne,
  runThroneGuardianPhaseThree,
  runThroneGuardianPhaseTwo,
  tickThroneGuardianSkillCooldowns,
} from '../../features/monsters/throne-guardian-phases.js';
import {
  calculateThroneKnockback,
  riftJump,
  throneGuardianCharge,
} from '../../features/monsters/throne-guardian-skill-movement.js';
import {
  summonChaosEchoes,
  summonRoyalGuards,
  summonTombstones,
  spectralBarrage,
} from '../../features/monsters/throne-guardian-summoning.js';
import { receiveThroneGuardianStatus } from '../../features/monsters/throne-guardian-status.js';
/**
 * entities/monsters/王座守护者
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/monsters/王座守护者';

export function install($game) {
  // Original statement 298, HTML line 13639
  $game.addInitializer(298, function () {
    $game.initialize(
      '王座守护者',
      class 王座守护者 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.王座守护者,
            类型: '王座守护者',
            基础生命值: 800,
            基础攻击力: 10,
            移动率: 0.8,
            掉落概率: 0,
            掉落物: new (entityContent($game).types.冲撞牛角)({ 强化: true }),
            基础攻击范围: 5,
            跟踪距离: 100,
            攻击冷却: 1,
            残血逃跑: false,
            ...配置,
          });
          this.当前阶段 = 1;
          this.技能冷却 = {
            三连重劈: 5,
            召唤皇家卫队: 20,
            王权冲锋: 6,
            圣光弹幕: 5,
            幽魂弹幕: 9,
            墓碑召唤: 20,
            裂隙跳跃: 5,
            领域脉冲: 8,
            召唤混沌回响: 10,
            混沌风暴: 15,
            生成混沌裂隙: 9,
            无尽回响: 7,
            螺旋圣光: 10,
            十字审判: 12,
          };
          this.技能冷却剩余 = { ...this.技能冷却 };
          this.皇家守卫列表 = [];
          this.无敌 = false;
          this.激活的墓碑列表 = [];
          this.无敌次数 = 0;
        }
        更新技能冷却(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            tickThroneGuardianSkillCooldowns(actor, this),
          );
        }
        受伤(伤害, 来源 = null) {
          const native = $game.players?.localIsObserver === true;
          const actor = native
            ? getWorldThroneDamageActor($game, this, 来源)
            : getLocalMonsterTargetingScope($game).actor;
          if (native && !actor) return false;
          return damageThroneGuardian(
            actor,
            this,
            伤害,
            来源,
            getLocalMonsterThronePorts($game, actor, this),
            (实际伤害) => super.受伤(实际伤害, 来源),
          );
        }
        尝试移动(actor) {
          return runWorldThroneAction($game, this, actor, (actor) => {
            moveThroneGuardian(actor, this, getLocalMonsterThronePorts($game, actor, this), () =>
              // Base monster movement owns only the engine context; its geometric target is
              // resolved independently. The qualified physical actor remains on throne skills.
              super.尝试移动(
                $game.players?.localIsObserver === true ? getLocalMonsterTargetingScope($game).actor : actor,
              ),
            );
          });
        }
        尝试攻击(actor) {
          return runWorldThroneAction($game, this, actor, (actor) => attackThroneGuardian(actor, this));
        }
        执行阶段一AI(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            runThroneGuardianPhaseOne(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        执行阶段二AI(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            runThroneGuardianPhaseTwo(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        执行阶段三AI(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            runThroneGuardianPhaseThree(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        王权冲锋(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            throneGuardianCharge(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        召唤皇家卫队(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            summonRoyalGuards(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        王座崩坏(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            collapseThrone(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        三连重劈(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            tripleThroneStrike(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        裂隙跳跃(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            riftJump(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        领域脉冲(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            thronePulse(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        计算最大玩家击退位置(actor, 起始X, 起始Y, 方向DX, 方向DY) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            calculateThroneKnockback(
              actor,
              this,
              getLocalMonsterThronePorts($game, actor, this),
              起始X,
              起始Y,
              方向DX,
              方向DY,
            ),
          );
        }
        召唤混沌回响(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            summonChaosEchoes(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        混沌化身(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            becomeChaosAvatar(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        混沌风暴(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            chaosStorm(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        圣光弹幕(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            holyLightBarrage(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        幽魂弹幕(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            spectralBarrage(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        墓碑召唤(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            summonTombstones(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        强制释放随机技能(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            forceRandomThroneSkill(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        无尽回响(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            endlessEcho(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        生成混沌裂隙(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            createChaosRifts(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        混沌之触(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            chaosTouch(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        螺旋圣光(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            spiralHolyLight(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        十字审判(actor) {
          return runWorldThroneAction($game, this, actor, (actor) =>
            crossJudgment(actor, this, getLocalMonsterThronePorts($game, actor, this)),
          );
        }
        获得效果(状态效果) {
          return receiveThroneGuardianStatus(this, 状态效果, (effect) => super.获得效果(effect));
        }
      },
    );
  });
}
