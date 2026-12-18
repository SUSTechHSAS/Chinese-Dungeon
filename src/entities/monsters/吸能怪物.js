import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterEnergyLeechPorts } from '../../application/monster-energy-leech.js';
import {
  attackEnergyLeechMonster,
  moveEnergyLeechMonster,
  suckEnergyLeechPlayer,
} from '../../features/monsters/energy-leech.js';

/**
 * entities/monsters/吸能怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/monsters/吸能怪物';

export function install($game) {
  // Original statement 305, HTML line 16094
  $game.addInitializer(305, function () {
    $game.initialize(
      '吸能怪物',
      class 吸能怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.吸能怪物,
            类型: '吸能怪物',
            基础生命值: 28 + (配置.强化 ? 12 : 0),
            基础攻击力: 4 + (配置.强化 ? 2 : 0),
            掉落物: new (entityContent($game).types.能量药水)({ 数量: 1 }),
            掉落概率: 0.4,
            基础攻击范围: 2, // 增加攻击范围以便吸附
            ...配置,
          });
          this.吸能比例 = 配置.吸能比例 ?? 0.3 + (配置.强化 ? 0.15 : 0);
          this.最小吸能 = 配置.最小吸能 ?? 5 + (配置.强化 ? 10 : 0);
          this.吸附距离 = 配置.吸附距离 ?? 2 + (配置.强化 ? 1 : 0);
          this.吸附冷却 = 配置.吸附冷却 ?? 3 - (配置.强化 ? 1 : 0); // 吸附技能冷却时间
          this.吸附冷却剩余 = 配置.吸附冷却剩余 ?? 0;
        }

        尝试移动() {
          const ports = getLocalMonsterEnergyLeechPorts($game);
          moveEnergyLeechMonster(ports.actor, this, ports, () => super.尝试移动(ports.actor));
        }

        尝试攻击() {
          const ports = getLocalMonsterEnergyLeechPorts($game);
          return attackEnergyLeechMonster(ports.actor, this, ports, () => super.尝试攻击(ports.actor));
        }

        尝试吸附玩家() {
          const ports = getLocalMonsterEnergyLeechPorts($game);
          return suckEnergyLeechPlayer(ports.actor, this, ports);
        }
      },
    );
  });
}
