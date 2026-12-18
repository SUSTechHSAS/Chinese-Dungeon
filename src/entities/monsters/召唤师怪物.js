import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterSummonerPorts } from '../../application/monster-summoner.js';
import {
  initializeSummonerState,
  findSummonerEscape,
  moveSummonerMonster,
  attemptSummonerAttack,
  resolveSummonerDeath,
  summonMinions,
} from '../../features/monsters/summoner.js';

/**
 * entities/monsters/召唤师怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/monsters/召唤师怪物';

export function install($game) {
  // Original statement 308, HTML line 16592
  $game.addInitializer(308, function () {
    $game.initialize(
      '召唤师怪物',
      class 召唤师怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.召唤师怪物,
            类型: '召唤师怪物',
            基础生命值: 30 + (配置.强化 ? 15 : 0),
            基础攻击力: 3 + (配置.强化 ? 1 : 0),
            移动率: 0.8,
            掉落物: new (entityContent($game).types.死灵法杖)({ 强化: 配置.强化 }),
            掉落概率: 0.3,
            基础攻击范围: 4,
            跟踪距离: 15,
            ...配置,
          });
          Object.assign(
            this,
            initializeSummonerState(配置, () => entityContent($game).state.game.prng),
          );
          this.当前召唤物列表 = [];
          this.召唤物类 = entityContent($game).types.幽灵仆从;
        }

        尝试移动() {
          const ports = getLocalMonsterSummonerPorts($game);
          moveSummonerMonster(ports.actor, this, ports, () => super.尝试移动(ports.actor));
        }

        选择逃离目标(目标X, 目标Y, 范围 = 10, actor) {
          const ports = getLocalMonsterSummonerPorts($game);
          if (actor !== ports.actor) throw new TypeError('Summoner escape requires this runtime local actor');
          return findSummonerEscape(actor, this, 目标X, 目标Y, 范围, ports);
        }

        尝试召唤() {
          const ports = getLocalMonsterSummonerPorts($game);
          return summonMinions(ports.actor, this, ports);
        }

        尝试攻击() {
          const ports = getLocalMonsterSummonerPorts($game);
          return attemptSummonerAttack(ports.actor, this, ports, () => super.尝试攻击(ports.actor));
        }

        受伤(伤害, 来源 = null) {
          const ports = getLocalMonsterSummonerPorts($game);
          resolveSummonerDeath(ports.actor, this, ports, () => super.受伤(伤害, 来源));
        }
      },
    );
  });
}
