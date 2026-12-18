/**
 * entities/monsters/大史莱姆怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/monsters/大史莱姆怪物';
import { getLocalMonsterSlimePorts } from '../../application/monster-slimes.js';
import { attackBigSlime, damageBigSlime, splitBigSlime } from '../../features/monsters/slimes.js';

export function install($game) {
  // Original statement 311, HTML line 17106
  $game.addInitializer(311, function () {
    $game.initialize(
      '大史莱姆怪物',
      class 大史莱姆怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.大史莱姆,
            类型: '大史莱姆',
            基础生命值: 40 + (配置.强化 ? 20 : 0),
            基础攻击力: 5 + (配置.强化 ? 2 : 0),
            移动率: 0.6, // 移动较慢
            掉落物: new (entityContent($game).types.金币)({
              数量: Math.floor(entityContent($game).state.game.prng.call(void 0) * 8) + 3,
            }),
            掉落概率: 0.8,
            攻击冷却: 1,
            ...配置,
          });
          this.分裂数量 = 配置.分裂数量 ?? 2 + (配置.强化 ? 1 : 0);
        }

        尝试攻击() {
          const ports = getLocalMonsterSlimePorts($game);
          return attackBigSlime(ports.actor, this, ports, () => super.尝试攻击(ports.actor));
        }

        受伤(伤害, 来源 = null) {
          const ports = getLocalMonsterSlimePorts($game);
          damageBigSlime(ports.actor, this, 伤害, 来源, ports, (amount, source) =>
            super.受伤(amount, source),
          );
        }

        分裂() {
          const ports = getLocalMonsterSlimePorts($game);
          splitBigSlime(ports.actor, this, ports);
        }
      },
    );
  });
}
