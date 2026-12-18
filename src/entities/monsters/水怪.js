import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterWaterPorts } from '../../application/monster-water.js';
import {
  attackWaterMonster,
  damageWaterMonster,
  findWaterMonsterPath,
  isWaterMonsterPositionValid,
  isWaterwayConnected,
  moveWaterMonster,
  activateWaterMonster,
} from '../../features/monsters/water-monster.js';

/**
 * entities/monsters/水怪
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/monsters/水怪';

export function install($game) {
  // Original statement 288, HTML line 12553
  $game.addInitializer(288, function () {
    $game.initialize(
      '水怪',
      class 水怪 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: ' ',
            类型: '水怪',
            基础生命值: 30 + (配置.强化 ? 20 : 0),
            基础攻击力: 6 + (配置.强化 ? 2 : 0),
            移动率: 1.0,
            掉落概率: 0.3,
            掉落物: new (entityContent($game).types.治疗药水)({ 数量: 1 }),
            基础攻击范围: 1,
            跟踪距离: 30,
            ...配置,
          });
          this.已激活 = false;
          this.状态 = entityContent($game).data.怪物状态.休眠;
          this.基础颜色 = '#00FFFF';
          if (配置?.玩家放置) this.图标 = entityContent($game).state.render.图标映射.水怪;
        }

        尝试移动() {
          const ports = getLocalMonsterWaterPorts($game);
          moveWaterMonster(ports.actor, this, ports, () => super.尝试移动(ports.actor));
        }

        位置合法(x, y, 忽略怪物 = false) {
          const ports = getLocalMonsterWaterPorts($game);
          return isWaterMonsterPositionValid(this, x, y, 忽略怪物, ports, (...args) =>
            super.位置合法(...args),
          );
        }

        计算目标路径(目标X, 目标Y) {
          return findWaterMonsterPath(this, 目标X, 目标Y, getLocalMonsterWaterPorts($game));
        }

        检查水域连通(目标X, 目标Y) {
          return isWaterwayConnected(this, 目标X, 目标Y, getLocalMonsterWaterPorts($game));
        }

        激活() {
          const ports = getLocalMonsterWaterPorts($game);
          activateWaterMonster(ports.actor, this, ports);
        }

        尝试攻击() {
          const ports = getLocalMonsterWaterPorts($game);
          return attackWaterMonster(ports.actor, this, ports, () => super.尝试攻击(ports.actor));
        }

        受伤(伤害, 来源) {
          const ports = getLocalMonsterWaterPorts($game);
          damageWaterMonster(this, 伤害, 来源, (...args) => super.受伤(...args), ports);
        }
      },
    );
  });
}
