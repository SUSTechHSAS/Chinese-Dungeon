/** entities/traps/远射陷阱: registrations grouped by their actual responsibility. */
import { entityContent } from '../../application/entity-content-context.js';
import { getLocalRangedTrapPorts } from '../../application/ranged-trap.js';
import { fireRangedTrap } from '../../features/monsters/ranged-trap-attack.js';
export const id = 'entities/traps/远射陷阱';

export function install($game) {
  // Original statement 423, HTML line 29104
  $game.addInitializer(423, function () {
    $game.initialize(
      '远射陷阱',
      class 远射陷阱 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          if (
            entityContent($game).state.game.prng.call(void 0) < 0.15 &&
            配置.强化 === undefined &&
            entityContent($game).state.game.游戏状态 === '游戏中' &&
            !entityContent($game).state.game.是否是自定义关卡
          )
            配置.强化 = true;
          super({
            图标: entityContent($game).state.render.图标映射.远射陷阱,
            类型: '远射陷阱',
            基础生命值: 80 + (配置.强化 ? 40 : 0),
            基础攻击力: 3 + (配置.强化 ? 3 : 0),
            移动率: 0,
            掉落概率: 0,
            基础攻击范围: 8,
            跟踪距离: 12,
            攻击冷却: 3 + (配置.强化 ? 1 : 0),
            ...配置,
          });
          //this.状态 = 怪物状态.活跃;
        }

        get 固定位置() {
          return true;
        }

        尝试移动() {
          return;
        }

        尝试攻击(actor) {
          const ports = getLocalRangedTrapPorts($game, actor);
          return fireRangedTrap(actor, this, ports, ports.getVictimAtCell);
        }
      },
    );
  });
}
