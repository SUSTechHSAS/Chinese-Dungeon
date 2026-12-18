import { entityContent } from '../../application/entity-content-context.js';
import { damageLocalMonster } from '../../application/monster-damage.js';
import { attackLocalMonster } from '../../application/monster-attack.js';
import {
  findLocalMonsterPath,
  findMonsterTargetPathForRuntime,
  getLocalMonsterNavigationPorts,
} from '../../application/monster-navigation.js';
import { getLocalMonsterTargetingScope } from '../../application/monster-targeting.js';
import { chooseMonsterTarget, findNearestMonsterTarget } from '../../features/monsters/targeting.js';
import { triggerMonsterSkills } from '../../features/monsters/skills.js';
import { findMonsterEscape } from '../../features/monsters/navigation.js';
import { evadeLocalMonsterBomb } from '../../application/monster-bomb-evasion.js';
import {
  runLocalMonsterMovementTurn,
  tryLocalMonsterEscape,
  tryLocalMonsterPotion,
} from '../../application/monster-movement-turn.js';
import { processLocalMonsterTerrainEffect } from '../../application/monster-terrain-effects.js';
import {
  checkLocalMonsterMovementFeasibility,
  isLocalMonsterPositionValid,
  planLocalMonsterMovement,
} from '../../application/monster-movement-planning.js';
import { trackLocalMonster } from '../../application/monster-tracking.js';
import { addLocalMonsterDropBuffs } from '../../application/monster-drop-buffs.js';
import { drawLocalMonsterHealthBar } from '../../application/monster-health-bar.js';
import { triggerLocalMonsterHitAnimation } from '../../application/monster-hit-animation.js';
import { drawLocalMonsterBuffEffects } from '../../application/monster-buff-display.js';
import {
  calculateMonsterAttackRange,
  calculateMonsterMovementDistance,
} from '../../features/monsters/progression.js';
import {
  getLocalMonsterAttack,
  getLocalMonsterColor,
  getLocalMonsterDropRate,
  getLocalMonsterHealth,
  initializeLocalMonsterProgression,
} from '../../application/monster-progression.js';
import {
  findLocalMonsterKnockbackPosition,
  moveLocalMonsterRandomly,
  restoreLocalMonsterBackground,
  saveLocalMonsterPositionType,
} from '../../application/monster-position.js';

/**
 * entities/base/怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/base/怪物';

export function install($game) {
  // Original statement 282, HTML line 9903
  $game.addInitializer(282, function () {
    $game.initialize(
      '怪物',
      class 怪物 {
        constructor(配置 = {}) {
          this.房间ID = 配置.房间ID === undefined ? null : 配置.房间ID;
          this.x = 配置.x === undefined ? null : 配置.x;
          this.y = 配置.y === undefined ? null : 配置.y;
          this.目标路径 = [];
          this.状态 = 配置.状态 || entityContent($game).data.怪物状态.休眠;
          this.基础生命值 = 配置.基础生命值 || 23;
          this.基础攻击力 = 配置.基础攻击力 || 3;
          this.移动率 = 配置.移动率 || 0.7;
          this.图标 = 配置.图标 || entityContent($game).state.render.图标映射.怪物;
          this.类型 = 配置.类型 || '怪物';
          this.掉落物 =
            配置.掉落物 ||
            new (entityContent($game).types.金币)({
              数量: Math.floor(entityContent($game).state.game.prng.call(void 0) * 5) + 1,
            });
          ((this.掉落概率 = 配置.掉落概率 ?? 0.9), (this.血条元素 = null));
          this.受击动画 = false;
          this.基础攻击范围 = 配置.基础攻击范围 || 1;
          this.受伤冻结回合 = 配置.受伤冻结回合 || 1;
          this.基础移动距离 = 配置.基础移动距离 || 1;
          this.始终追踪玩家 = 配置.始终追踪玩家 || false;
          this.跟踪距离 =
            配置.跟踪距离 + (entityContent($game).state.world.地牢生成方式 == 'maze' ? 10 : 0) ||
            15 + (entityContent($game).state.world.地牢生成方式 == 'maze' ? 10 : 0);
          this.基础颜色 = 配置.颜色 || '#FFFFFF';
          this.强化 = 配置.强化 || false;

          this.攻击冷却 = 配置.攻击冷却 || 0;
          this.受伤冻结回合剩余 = 0;
          this.攻击冷却回合剩余 = 0;
          this.当前格 = 配置.当前格 ?? null;
          if (this.房间ID === null && this.y !== null && this.x !== null) {
            this.房间ID = entityContent($game).state.world.房间地图[this.y][this.x];
          }
          this.仇恨 = null;
          this.残血逃跑 = 配置.残血逃跑 ?? true;
          this.携带药水 = 配置.携带药水 || null;
          this.永久增益 = 配置.永久增益 || [];
          this.战斗爽 = null;
          this.技能池 = [];
          this.本回合行动次数 = 1;
          initializeLocalMonsterProgression($game, this, 配置);
        }
        触发技能(时机, 额外参数 = {}) {
          return triggerMonsterSkills(getLocalMonsterTargetingScope($game), this, 时机, 额外参数);
        }
        尝试使用药水(actor) {
          return tryLocalMonsterPotion($game, actor, this);
        }

        尝试逃跑(actor) {
          return tryLocalMonsterEscape($game, actor, this);
        }

        绘制增益效果(屏幕X, 屏幕Y) {
          drawLocalMonsterBuffEffects($game, this, 屏幕X, 屏幕Y);
        }

        追踪玩家(actor) {
          return trackLocalMonster($game, actor, this);
        }
        尝试添加随机词条到掉落物(物品实例, actor) {
          return addLocalMonsterDropBuffs($game, actor, 物品实例);
        }
        计算路径(目标X, 目标Y) {
          return findLocalMonsterPath($game, this, 目标X, 目标Y);
        }
        计算目标路径(目标X, 目标Y) {
          return findMonsterTargetPathForRuntime($game, this, 目标X, 目标Y);
        }

        寻找最近怪物目标() {
          return findNearestMonsterTarget(getLocalMonsterTargetingScope($game), this);
        }
        寻找并远离危险炸弹(actor) {
          return evadeLocalMonsterBomb($game, actor, this);
        }
        随机移动() {
          return moveLocalMonsterRandomly($game, this);
        }
        尝试移动(actor) {
          return runLocalMonsterMovementTurn($game, actor, this);
        }
        处理地形效果() {
          processLocalMonsterTerrainEffect($game, this);
        }
        规划移动路径() {
          return planLocalMonsterMovement($game, this);
        }

        检查移动可行性(fromX, fromY, toX, toY) {
          return checkLocalMonsterMovementFeasibility($game, this, fromX, fromY, toX, toY);
        }
        位置合法(x, y) {
          return isLocalMonsterPositionValid($game, this, x, y);
        }

        恢复背景类型() {
          return restoreLocalMonsterBackground($game, this);
        }

        保存新位置类型(x, y) {
          return saveLocalMonsterPositionType($game, this, x, y);
        }
        选择逃离目标(目标X, 目标Y, 范围 = 10, actor) {
          const { ports } = getLocalMonsterNavigationPorts($game, actor);
          return findMonsterEscape(actor, this, 目标X, 目标Y, 范围, ports);
        }
        选择目标() {
          return chooseMonsterTarget(getLocalMonsterTargetingScope($game), this);
        }
        尝试攻击(actor) {
          return attackLocalMonster($game, actor, this, 怪物);
        }
        get 攻击范围() {
          return calculateMonsterAttackRange(this);
        }
        get 生命值() {
          return getLocalMonsterHealth($game, this);
        }

        get 攻击力() {
          return getLocalMonsterAttack($game, this);
        }
        get 颜色() {
          return getLocalMonsterColor($game, this);
        }
        get 移动距离() {
          return calculateMonsterMovementDistance(this);
        }

        get 物品掉率() {
          return getLocalMonsterDropRate($game, this);
        }
        获得效果(状态效果) {
          return true;
        }
        计算最大甩飞位置(起始X, 起始Y, 方向DX, 方向DY, 最大距离) {
          return findLocalMonsterKnockbackPosition($game, this, 起始X, 起始Y, 方向DX, 方向DY, 最大距离);
        }
        受伤(伤害, 来源 = null) {
          return damageLocalMonster($game, this, 伤害, 来源, 怪物);
        }

        绘制血条(隐藏血条 = false) {
          drawLocalMonsterHealthBar($game, this, 隐藏血条);
        }
        触发受击动画() {
          triggerLocalMonsterHitAnimation($game, this);
        }
      },
    );
  });
}
