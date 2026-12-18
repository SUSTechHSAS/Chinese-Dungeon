/**
 * entities/monsters/萨满怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterShamanPorts } from '../../application/monster-shaman.js';
import {
  attackShaman,
  findShamanHealingTarget,
  healShamanTarget,
  moveShaman,
} from '../../features/monsters/shaman.js';
export const id = 'entities/monsters/萨满怪物';

export function install($game) {
  // Original statement 310, HTML line 16957
  $game.addInitializer(310, function () {
    $game.initialize(
      '萨满怪物',
      class 萨满怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.萨满怪物,
            类型: '萨满怪物',
            基础生命值: 35 + (配置.强化 ? 10 : 0),
            基础攻击力: 2 + (配置.强化 ? 1 : 0),
            移动率: 0.9,
            掉落物: new (entityContent($game).types.治疗药水)({
              数量: Math.ceil(entityContent($game).state.game.prng.call(void 0) * 3),
            }),
            掉落概率: 0.5,
            基础攻击范围: 1,
            跟踪距离: 12,
            ...配置,
          });
          this.治疗范围 = 配置.治疗范围 ?? 3 + (配置.强化 ? 2 : 0);
          this.治疗量 = 配置.治疗量 ?? 8 + (配置.强化 ? 4 : 0);
          this.治疗冷却 = 配置.治疗冷却 ?? 1 - (配置.强化 ? 1 : 0);
          this.治疗冷却剩余 =
            配置.治疗冷却剩余 ??
            Math.floor(entityContent($game).state.game.prng.call(void 0) * (this.治疗冷却 + 1));
          this.优先治疗阈值 = 配置.优先治疗阈值 ?? 0.7;
        }

        尝试移动() {
          const ports = getLocalMonsterShamanPorts($game);
          return moveShaman(ports.actor, this, ports, () => super.尝试移动(ports.actor));
        }

        尝试攻击() {
          const ports = getLocalMonsterShamanPorts($game);
          return attackShaman(ports.actor, this, ports, () => super.尝试攻击(ports.actor));
        }

        寻找待治疗友军() {
          const ports = getLocalMonsterShamanPorts($game);
          return findShamanHealingTarget(ports.actor, this, ports);
        }

        执行治疗(目标) {
          const ports = getLocalMonsterShamanPorts($game);
          return healShamanTarget(ports.actor, this, 目标, ports);
        }
      },
    );
  });
}
