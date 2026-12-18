import { entityContent } from '../../application/entity-content-context.js';
import { resolvePotionContext } from '../../application/potion-context.js';
import { corrodeMonsterEquipment } from '../../features/items/equipment-corrosion.js';
import { getLocalMonsterCorrosionPorts } from '../../application/monster-corrosion.js';
import { attackCorrosiveMonster } from '../../features/monsters/corrosion-attack.js';
/**
 * entities/monsters/腐蚀怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/monsters/腐蚀怪物';

export function install($game) {
  // Original statement 303, HTML line 15697
  $game.addInitializer(303, function () {
    $game.initialize(
      '腐蚀怪物',
      class 腐蚀怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.腐蚀怪物,
            类型: '腐蚀怪物',
            基础生命值: 35 + (配置.强化 ? 15 : 0),
            基础攻击力: 4 + (配置.强化 ? 2 : 0),
            掉落物: new (entityContent($game).types.重铸台)({}),
            掉落概率: 0.1,
            攻击冷却: 1,
            ...配置,
          });
          this.腐蚀强度 = 配置.腐蚀强度 ?? 1 + (配置.强化 ? 1 : 0);
          this.腐蚀持续 = 配置.腐蚀持续 ?? 4 + (配置.强化 ? 2 : 0);
        }

        尝试攻击() {
          const ports = getLocalMonsterCorrosionPorts($game);
          return attackCorrosiveMonster(ports.actor, this, ports, () => super.尝试攻击(ports.actor));
        }

        应用效果() {
          const { actor, ports } = resolvePotionContext($game, this);
          return corrodeMonsterEquipment(actor, this, ports);
        }
        移除效果() {
          return true;
        }
      },
    );
  });
}
