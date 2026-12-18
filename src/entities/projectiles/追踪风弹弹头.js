/** entities/projectiles/追踪风弹弹头: registrations grouped by their actual responsibility. */
import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterProjectilePorts } from '../../application/monster-projectiles.js';
import { getWorldTrackingWind } from '../../application/world-actor-tracking-wind.js';
import {
  explodeTrackingWindMissile,
  findNearestTrackingWindTarget,
  moveTrackingWindMissile,
} from '../../features/projectiles/tracking-wind-missile.js';

export const id = 'entities/projectiles/追踪风弹弹头';

export function install($game) {
  // Original statement 290, HTML line 12762
  $game.addInitializer(290, function () {
    $game.initialize(
      '追踪风弹弹头',
      class 追踪风弹弹头 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.旋风,
            类型: '追踪风弹弹头',
            基础生命值: 1,
            基础攻击力: 0,
            移动率: 1.0,
            掉落概率: 0,
            基础移动距离: 1 + (配置.强化 ? 1 : 0),
            跟踪距离: 99,
            ...配置,
          });
          this.生命周期 = 25;
          this.状态 = entityContent($game).data.怪物状态.活跃;
        }

        尝试移动(actor) {
          const owned = getWorldTrackingWind($game, this);
          if (owned) return owned.move(actor);
          if (this.当前生命值 <= 0) return;
          const ports = getLocalMonsterProjectilePorts($game);
          return moveTrackingWindMissile(actor, this, ports, {
            findTarget: () => this.寻找最近怪物目标(actor),
            findPath: (x, y) => this.计算路径(x, y),
            moveBase: () => super.尝试移动(actor),
            explode: () => this.触发爆炸(actor),
          });
        }

        寻找最近怪物目标(actor) {
          const owned = getWorldTrackingWind($game, this);
          if (owned) return owned.nearest(actor);
          if (this.当前生命值 <= 0) return null;
          const ports = getLocalMonsterProjectilePorts($game);
          return findNearestTrackingWindTarget(actor, this, ports);
        }

        触发爆炸(actor) {
          const owned = getWorldTrackingWind($game, this);
          if (owned) return owned.explode(actor);
          if (this.当前生命值 <= 0) return;
          return explodeTrackingWindMissile(actor, this, getLocalMonsterProjectilePorts($game));
        }

        受伤(amount, source = null) {
          const owned = getWorldTrackingWind($game, this);
          return owned ? owned.hurt(amount, source) : super.受伤(amount, source);
        }

        绘制血条(隐藏血条 = true) {}

        尝试攻击() {
          return false;
        }
      },
    );
  });
}
