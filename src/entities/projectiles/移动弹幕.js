/** entities/projectiles/移动弹幕: registrations grouped by their actual responsibility. */
import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterProjectilePorts } from '../../application/monster-projectiles.js';
import {
  attackMovingSpirit,
  moveMovingSpirit,
  removeMovingSpirit,
} from '../../features/projectiles/moving-spirit.js';
import { hideMonsterHealthBar } from '../../ui/monster-health-bar.js';
export const id = 'entities/projectiles/移动弹幕';

export function install($game) {
  // Original statement 296, HTML line 13537
  $game.addInitializer(296, function () {
    $game.initialize(
      '移动弹幕',
      class 移动弹幕 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.移动弹幕,
            类型: '移动弹幕',
            基础生命值: 1, // 一击即碎
            基础攻击力: 8 + (配置.强化 ? 4 : 0),
            移动率: 1.0,
            掉落概率: 0,
            基础攻击范围: 1,
            跟踪距离: 99,
            基础移动距离: 2,
            ...配置,
          });
          this.生命周期 = 15; // 存在15回合
          this.状态 = entityContent($game).data.怪物状态.活跃;
        }

        尝试移动(actor) {
          const ports = getLocalMonsterProjectilePorts($game);
          return moveMovingSpirit(
            actor,
            this,
            ports,
            (x, y) => this.计算路径(x, y),
            () => super.尝试移动(actor),
          );
        }

        尝试攻击(actor) {
          return attackMovingSpirit(actor, this, getLocalMonsterProjectilePorts($game));
        }

        受伤(伤害, 来源 = null) {
          return removeMovingSpirit(this, getLocalMonsterProjectilePorts($game));
        }

        绘制血条(隐藏血条 = true) {
          return hideMonsterHealthBar(this);
        }
      },
    );
  });
}
