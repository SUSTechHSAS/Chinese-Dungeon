/**
 * entities/monsters/小史莱姆怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/monsters/小史莱姆怪物';
import { getLocalMonsterSlimePorts } from '../../application/monster-slimes.js';
import { attackSmallSlime } from '../../features/monsters/slimes.js';

export function install($game) {
  // Original statement 312, HTML line 17228
  $game.addInitializer(312, function () {
    $game.initialize(
      '小史莱姆怪物',
      class 小史莱姆怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.小史莱姆,
            类型: '小史莱姆',
            基础生命值: 15 + (配置.强化 ? 10 : 0),
            基础攻击力: 3 + (配置.强化 ? 1 : 0),
            移动率: 1, // 移动较快
            掉落物: new (entityContent($game).types.金币)({
              数量: Math.floor(entityContent($game).state.game.prng.call(void 0) * 3) + 1,
            }),
            掉落概率: 0.5,
            攻击冷却: 0, // 攻击更快
            基础攻击范围: 1,
            基础移动距离: 2, // 可以移动两格
            ...配置,
          });
        }

        尝试攻击() {
          const ports = getLocalMonsterSlimePorts($game);
          return attackSmallSlime(ports.actor, this, ports, () => super.尝试攻击(ports.actor));
        }
      },
    );
  });
}
