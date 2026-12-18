/**
 * entities/monsters/佣兵单位
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/monsters/佣兵单位';

export function install($game) {
  // Original statement 459, HTML line 31745
  $game.addInitializer(459, function () {
    $game.initialize(
      '佣兵单位',
      class 佣兵单位 extends entityContent($game).types.骷髅仆从 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.佣兵,
            类型: '佣兵单位',
            基础生命值: 1000,
            基础攻击力: 15,
            移动率: 1.0,
            跟踪距离: 20,
            ...配置,
          });
          this.跟随层数 = 配置.跟随层数 ?? 3;
          this.生命周期 = 999999;
        }
        尝试移动() {
          const owned = getSkeletonMinion($game, this);
          if (owned) return owned.move();
          if ($game.players?.localIsObserver === true) return false;
          const ports = getLocalMonsterMinionPorts($game);
          moveMercenaryMinion(ports.actor, this, ports, () => super.尝试移动(ports.actor));
        }
      },
    );
  });
}
import { getLocalMonsterMinionPorts } from '../../application/monster-minions.js';
import { getSkeletonMinion } from '../../application/world-actor-minions.js';
import { moveMercenaryMinion } from '../../features/monsters/minions.js';
