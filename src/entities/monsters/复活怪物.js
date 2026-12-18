import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterResurrectionPorts } from '../../application/monster-resurrection.js';
import {
  advanceResurrectionCooldown,
  attackResurrectionMonster,
  damageResurrectionMonster,
  recordResurrectionTarget,
} from '../../features/monsters/resurrection.js';

/**
 * entities/monsters/复活怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/monsters/复活怪物';

export function install($game) {
  // Original statement 293, HTML line 13243
  $game.addInitializer(293, function () {
    $game.initialize(
      '复活怪物',
      class 复活怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.复活怪物,
            类型: '复活怪物',
            基础生命值: 40 + (配置.强化 ? 30 : 0),
            基础攻击力: 6 + (配置.强化 ? 3 : 0),
            移动率: 0.7,
            掉落物: null,
            掉落概率: 0,
            ...配置,
          });
          this.复活冷却 = 配置.复活冷却 ?? 5;
          //this.复活冷却剩余 = 配置.复活冷却剩余??5;
          this.最近击杀列表 = [];
        }
        加入复活怪物(怪物) {
          recordResurrectionTarget(this, 怪物);
        }

        尝试移动() {
          const ports = getLocalMonsterResurrectionPorts($game);
          advanceResurrectionCooldown(ports.actor, this, ports, () => super.尝试移动(ports.actor));
        }

        尝试攻击() {
          const ports = getLocalMonsterResurrectionPorts($game);
          return attackResurrectionMonster(ports.actor, this, ports, () => super.尝试攻击(ports.actor));
        }

        受伤(伤害, 来源 = null) {
          const ports = getLocalMonsterResurrectionPorts($game);
          damageResurrectionMonster(ports.actor, this, 伤害, 来源, ports, (amount, source) =>
            super.受伤(amount, source),
          );
        }
      },
    );
  });
}
