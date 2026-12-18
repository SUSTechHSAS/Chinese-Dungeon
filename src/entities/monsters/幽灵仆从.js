import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterSummonerPorts } from '../../application/monster-summoner.js';
import { moveGhostMinion, selectGhostMinionTarget } from '../../features/monsters/summoner.js';

/**
 * entities/monsters/幽灵仆从
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/monsters/幽灵仆从';

export function install($game) {
  // Original statement 309, HTML line 16911
  $game.addInitializer(309, function () {
    $game.initialize(
      '幽灵仆从',
      class 幽灵仆从 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.幽灵仆从,
            类型: '幽灵仆从',
            基础生命值: 10 + (配置.强化 ? 3 : 0),
            基础攻击力: 2 + (配置.强化 ? 1 : 0),
            移动率: 1.0,
            掉落物: null,
            掉落概率: 0,
            基础攻击范围: 1,
            跟踪距离: 10,
            ...配置,
          });
          this.生命周期 = 8 + (配置.强化 ? 4 : 0);
          this.召唤者 = 配置.召唤者;
        }

        尝试移动() {
          const ports = getLocalMonsterSummonerPorts($game);
          moveGhostMinion(ports.actor, this, ports, () => super.尝试移动(ports.actor));
        }

        选择目标() {
          const ports = getLocalMonsterSummonerPorts($game);
          return selectGhostMinionTarget(ports.actor, ports, this);
        }
      },
    );
  });
}
