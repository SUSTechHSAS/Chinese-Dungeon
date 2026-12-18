/**
 * entities/monsters/墓碑
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/monsters/墓碑';
import {
  getLocalMonsterTombstoneDamagePorts,
  getLocalMonsterTombstonePorts,
} from '../../application/monster-tombstone.js';
import { attackTombstone, damageTombstone, moveTombstone } from '../../features/monsters/tombstone.js';

export function install($game) {
  // Original statement 297, HTML line 13590
  $game.addInitializer(297, function () {
    $game.initialize(
      '墓碑',
      class 墓碑 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.墓碑,
            类型: '墓碑',
            基础生命值: 40 + (配置.强化 ? 40 : 0),
            基础攻击力: 0,
            移动率: 0, // 不会移动
            掉落概率: 0.1,
            掉落物: new (entityContent($game).types.金币)({ 数量: 50 }),
            ...配置,
          });
          this.召唤冷却 = 5;
          this.召唤冷却剩余 = Math.floor(entityContent($game).state.game.prng.call(void 0) * 5);
          this.守护者 = 配置.守护者; // 引用Boss实例
          this.状态 = entityContent($game).data.怪物状态.活跃;
        }

        尝试移动(actor) {
          const ports = getLocalMonsterTombstonePorts($game, actor);
          moveTombstone(actor, this, ports, (damage, source) => this.受伤(damage, source));
        }

        尝试攻击(actor) {
          const ports = getLocalMonsterTombstonePorts($game, actor);
          return attackTombstone(actor, this, ports);
        }

        受伤(伤害, 来源 = null) {
          damageTombstone(this, 伤害, 来源, getLocalMonsterTombstoneDamagePorts($game), (damage, source) =>
            super.受伤(damage, source),
          );
        }
      },
    );
  });
}
