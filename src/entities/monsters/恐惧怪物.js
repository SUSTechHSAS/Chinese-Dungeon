/**
 * entities/monsters/恐惧怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterFearPorts } from '../../application/monster-fear.js';
import { attackFearMonster } from '../../features/monsters/fear.js';
export const id = 'entities/monsters/恐惧怪物';

export function install($game) {
  // Original statement 324, HTML line 18981
  $game.addInitializer(324, function () {
    $game.initialize(
      '恐惧怪物',
      class 恐惧怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.恐惧怪物,
            类型: '恐惧怪物',
            基础生命值: 30 + (配置.强化 ? 15 : 0),
            基础攻击力: 5 + (配置.强化 ? 2 : 0),
            移动率: 0.6,
            掉落物: new (entityContent($game).types.恐惧魔杖)({ 强化: 配置.强化 ?? false }),
            掉落概率: 0.8,
            基础攻击范围: 2,
            跟踪距离: 10,
            数据: {
              恐惧持续时间: 3 + (配置?.强化 ? 2 : 0),
              ...配置.数据,
            },
            ...配置,
          });
          this.击退距离 = 2 + (配置.强化 ? 1 : 0);
        }

        尝试攻击() {
          const ports = getLocalMonsterFearPorts($game);
          return attackFearMonster(ports.actor, this, ports, () => super.尝试攻击(ports.actor));
        }
      },
    );
  });
}
