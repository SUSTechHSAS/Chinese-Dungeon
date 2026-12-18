/**
 * entities/monsters/吸血鬼
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/monsters/吸血鬼';
import { getLocalMonsterVampirePorts } from '../../application/monster-vampire.js';
import { attackVampireMonster } from '../../features/monsters/vampire.js';

export function install($game) {
  // Original statement 287, HTML line 12523
  $game.addInitializer(287, function () {
    $game.initialize(
      '吸血鬼',
      class 吸血鬼 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.吸血鬼,
            类型: '吸血鬼',
            基础生命值: 25 + (配置.强化 ? 15 : 0),
            基础攻击力: 6 + (配置.强化 ? 3 : 0),
            移动率: 0.8,
            掉落物: new (entityContent($game).types.吸血剑)({}),
            掉落概率: 0.2,
            攻击冷却: 1,
            ...配置,
          });
          this.吸血比例 = 配置.吸血比例 ?? 0.6 + (配置.强化 ? 0.25 : 0);
        }

        尝试攻击() {
          const ports = getLocalMonsterVampirePorts($game);
          return attackVampireMonster(ports.actor, this, ports, () => super.尝试攻击(ports.actor));
        }
      },
    );
  });
}
