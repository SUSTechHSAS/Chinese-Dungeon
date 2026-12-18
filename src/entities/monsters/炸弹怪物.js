/**
 * entities/monsters/炸弹怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterBombPorts } from '../../application/monster-bomb.js';
import {
  bombMonsterIconKey,
  moveBombMonster,
  placeBombForMonster,
  tryDestroyBombMonsterObstacle,
} from '../../features/monsters/bomb.js';
export const id = 'entities/monsters/炸弹怪物';

export function install($game) {
  // Original statement 315, HTML line 17624
  $game.addInitializer(315, function () {
    $game.initialize(
      '炸弹怪物',
      class 炸弹怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            基础移动距离: 配置.基础移动距离 ?? 2,
            图标: entityContent($game).state.render.图标映射[bombMonsterIconKey(配置.携带炸弹)],
            类型: '炸弹怪物',
            掉落物: new (entityContent($game).types.炸弹)({
              数量: Math.floor(entityContent($game).state.game.prng.call(void 0) * 5) + 1,
              强化: 配置.强化 || false,
            }),
            房间ID: 配置.房间ID || null,
            强化: 配置.强化 || false,
            x: 配置.x || null,
            y: 配置.y || null,
            状态: 配置.状态 || entityContent($game).data.怪物状态.休眠,
            生命值: 配置.基础生命值 || 45,
            基础攻击力: 配置.基础攻击力 || 3,
          });
          this.携带炸弹 = 配置.携带炸弹 ?? true;
        }

        获得效果(状态效果) {
          if (状态效果.类型 === '冻结') {
            this.携带炸弹 = false;
            this.图标 = entityContent($game).state.render.图标映射.怪物;
            this.基础移动距离 = 1;
          }
          return super.获得效果(状态效果);
        }

        尝试移动(_actor, turnPath) {
          const ports = getLocalMonsterBombPorts($game);
          return moveBombMonster(ports.actor, this, ports, {
            calculatePath: (x, y) => turnPath ?? this.计算路径(x, y),
            planPath: (dx, dy) => this.规划移动路径(dx, dy),
            moveBase: () => super.尝试移动(ports.actor),
            destroyObstacles: () => this.尝试摧毁障碍物(),
            placeBomb: (x, y) => this.放置炸弹(x, y),
          });
        }

        尝试摧毁障碍物() {
          const ports = getLocalMonsterBombPorts($game);
          return tryDestroyBombMonsterObstacle(ports.actor, this, ports, {
            calculatePath: (x, y) => this.计算路径(x, y),
            moveBase: () => super.尝试移动(ports.actor),
            placeBomb: (x, y) => this.放置炸弹(x, y),
          });
        }

        放置炸弹(目标X, 目标Y) {
          const ports = getLocalMonsterBombPorts($game);
          return placeBombForMonster(ports.actor, this, 目标X, 目标Y, ports);
        }
      },
    );
  });
}
