import { entityContent } from '../../application/entity-content-context.js';
import { getLocalTornadoPorts } from '../../application/monster-tornado.js';
import {
  attackTornadoMinion,
  moveTornadoMinion,
  rejectTornadoStatus,
  removeTornadoMinion,
  triggerTornadoMinion,
} from '../../features/monsters/tornado-minions.js';
import { hideTornadoHealthBar } from '../../ui/tornado-minion.js';

/** entities/hazards/旋风: registrations grouped by their actual responsibility. */
export const id = 'entities/hazards/旋风';

export function install($game) {
  // Original statement 317, HTML line 17913
  $game.addInitializer(317, function () {
    $game.initialize(
      '旋风',
      class 旋风 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.旋风,
            类型: '旋风',
            基础生命值: 5 + (配置.强化 ? 5 : 0), // 很脆弱
            基础攻击力: 0, // 不直接攻击
            移动率: 1.0, // 移动较快
            掉落概率: 0,
            基础攻击范围: 0, // 接触触发
            跟踪距离: 30, // 追踪范围大
            受伤冻结回合: 0, // 不受冻结影响移动
            基础移动距离: 2, // 移动快
            ...配置,
          });
          this.生命周期 = 10 + (配置.强化 ? 5 : 0); // 存在时间
        }

        尝试移动() {
          const ports = getLocalTornadoPorts($game);
          moveTornadoMinion(ports.actor, this, ports);
        }

        绘制血条(隐藏血条 = true) {
          hideTornadoHealthBar(this);
        }

        尝试攻击() {
          const ports = getLocalTornadoPorts($game);
          return attackTornadoMinion(ports.actor, this, ports);
        }
        获得效果(状态效果) {
          return rejectTornadoStatus(状态效果);
        }
        触发效果() {
          const ports = getLocalTornadoPorts($game);
          triggerTornadoMinion(ports.actor, this, ports);
        }

        移除自身() {
          removeTornadoMinion(this, getLocalTornadoPorts($game));
        }
      },
    );
  });
}
