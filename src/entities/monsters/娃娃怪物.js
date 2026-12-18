import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterSpecialMovementPorts } from '../../application/monster-special-movement.js';
import { getLocalMonsterResurrectionPorts } from '../../application/monster-resurrection.js';
import { moveDollMonster } from '../../features/monsters/special-movement.js';
import { transformDollMonster } from '../../features/monsters/resurrection.js';

/**
 * entities/monsters/娃娃怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/monsters/娃娃怪物';

export function install($game) {
  // Original statement 294, HTML line 13318
  $game.addInitializer(294, function () {
    $game.initialize(
      '娃娃怪物',
      class 娃娃怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.娃娃怪物,
            类型: '娃娃怪物',
            基础生命值: 15 + (配置.强化 ? 10 : 0),
            基础攻击力: 0,
            移动率: 1.0,
            掉落物: new (entityContent($game).types.金币)({ 数量: 20 }),
            掉落概率: 1,
            追踪距离: 15,
            ...配置,
          });
          this.生命周期 = 10;
        }

        尝试移动() {
          const ports = getLocalMonsterSpecialMovementPorts($game);
          moveDollMonster(ports.actor, this, ports, () => super.尝试移动(ports.actor));
        }

        变形() {
          const ports = getLocalMonsterResurrectionPorts($game);
          transformDollMonster(ports.actor, this, ports);
        }

        尝试攻击() {
          return false;
        }
      },
    );
  });
}
