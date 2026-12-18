/**
 * entities/monsters/分裂怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/monsters/分裂怪物';
import { getLocalMonsterSplittingPorts } from '../../application/monster-splitting.js';
import { moveSplitMonster, splitMonster } from '../../features/monsters/splitting.js';

export function install($game) {
  // Original statement 289, HTML line 12713
  $game.addInitializer(289, function () {
    $game.initialize(
      '分裂怪物',
      class 分裂怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.分裂怪物,
            类型: '分裂怪物',
            基础生命值: 18 + (配置.强化 ? 12 : 0),
            基础攻击力: 4 + (配置.强化 ? 2 : 0),
            移动率: 0.7,
            掉落概率: 0.1,
            掉落物: new (entityContent($game).types.金币)({ 数量: 5 }),
            ...配置,
          });
          this.分裂冷却 = 配置.分裂冷却 ?? 5 - (配置.强化 ? 1 : 0);
          this.分裂冷却剩余 = 配置.分裂冷却剩余 ?? this.分裂冷却;
        }

        尝试移动() {
          const ports = getLocalMonsterSplittingPorts($game);
          moveSplitMonster(ports.actor, this, ports, () => super.尝试移动(ports.actor));
        }

        尝试分裂() {
          const ports = getLocalMonsterSplittingPorts($game);
          return splitMonster(ports.actor, this, ports);
        }
      },
    );
  });
}
