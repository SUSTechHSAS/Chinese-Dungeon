/**
 * entities/monsters/骷髅仆从
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/monsters/骷髅仆从';

export function install($game) {
  // Original statement 307, HTML line 16384
  $game.addInitializer(307, function () {
    $game.initialize(
      '骷髅仆从',
      class 骷髅仆从 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.骷髅仆从,
            类型: '骷髅仆从',
            基础生命值: 15 + (配置.强化 ? 10 : 0),
            基础攻击力: 3 + (配置.强化 ? 2 : 0),
            移动率: 1.0,
            掉落概率: 0,
            基础攻击范围: 1,
            跟踪距离: 50,
            等级: 0,
            ...配置,
          });
          this.主人 = 配置.主人 ?? getLocalMonsterMinionPorts($game).actor.position;
          this.状态 = entityContent($game).data.怪物状态.活跃;
          this.生命周期 = 30 + (配置.强化 ? 20 : 0);
        }

        选择目标() {
          const owned = getSkeletonMinion($game, this);
          if (owned) return owned.select();
          const ports = getLocalMonsterMinionPorts($game);
          return selectSkeletonTarget(ports.actor, this, ports);
        }

        寻找最近怪物目标() {
          const owned = getSkeletonMinion($game, this);
          if (owned) return owned.nearest();
          const ports = getLocalMonsterMinionPorts($game);
          return findNearestSkeletonMonsterTarget(ports.actor, this, ports);
        }

        尝试移动() {
          const owned = getSkeletonMinion($game, this);
          if (owned) return owned.move();
          const ports = getLocalMonsterMinionPorts($game);
          moveSkeletonMinion(ports.actor, this, ports, () => super.尝试移动(ports.actor));
        }

        尝试攻击() {
          const owned = getSkeletonMinion($game, this);
          if (owned) return owned.attack();
          const ports = getLocalMonsterMinionPorts($game);
          return attackSkeletonMinion(ports.actor, this, ports);
        }

        受伤(伤害, 来源 = null) {
          const owned = getSkeletonMinion($game, this);
          if (owned) return owned.hurt(伤害, 来源);
          const ports = getLocalMonsterMinionPorts($game);
          return damageSkeletonMinion(ports.actor, this, 伤害, 来源, ports);
        }

        绘制血条(隐藏 = false) {
          const owned = getSkeletonMinion($game, this);
          if (owned) return owned.draw(() => drawLocalSkeletonMinionHealthBar($game, this, 隐藏));
          drawLocalSkeletonMinionHealthBar($game, this, 隐藏);
        }

        计算路径(x, y) {
          const owned = getSkeletonMinion($game, this);
          return owned ? owned.path(x, y) : super.计算路径(x, y);
        }
        计算目标路径(x, y) {
          const owned = getSkeletonMinion($game, this);
          return owned ? owned.targetPath(x, y) : super.计算目标路径(x, y);
        }
        选择逃离目标(x, y, range = 10, actor) {
          const owned = getSkeletonMinion($game, this);
          return owned ? owned.escape(x, y, range) : super.选择逃离目标(x, y, range, actor);
        }
        处理地形效果() {
          const owned = getSkeletonMinion($game, this);
          return owned ? owned.terrain() : super.处理地形效果();
        }
        随机移动() {
          const owned = getSkeletonMinion($game, this);
          return owned ? owned.randomMove() : super.随机移动();
        }
        恢复背景类型() {
          const owned = getSkeletonMinion($game, this);
          return owned ? owned.restore() : super.恢复背景类型();
        }
        保存新位置类型(x, y) {
          const owned = getSkeletonMinion($game, this);
          return owned ? owned.save(x, y) : super.保存新位置类型(x, y);
        }
        位置合法(x, y) {
          const owned = getSkeletonMinion($game, this);
          return owned ? owned.isValid(x, y) : super.位置合法(x, y);
        }
        检查移动可行性(fromX, fromY, toX, toY) {
          const owned = getSkeletonMinion($game, this);
          return owned ? owned.canMove(fromX, fromY, toX, toY) : super.检查移动可行性(fromX, fromY, toX, toY);
        }
        规划移动路径() {
          const owned = getSkeletonMinion($game, this);
          return owned ? owned.plan() : super.规划移动路径();
        }
      },
    );
  });
}
import { getLocalMonsterMinionPorts } from '../../application/monster-minions.js';
import { getSkeletonMinion } from '../../application/world-actor-minions.js';
import { drawLocalSkeletonMinionHealthBar } from '../../application/monster-health-bar.js';
import {
  attackSkeletonMinion,
  damageSkeletonMinion,
  findNearestSkeletonMonsterTarget,
  moveSkeletonMinion,
  selectSkeletonTarget,
} from '../../features/monsters/minions.js';
