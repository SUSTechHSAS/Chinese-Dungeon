/**
 * entities/monsters/蜘蛛怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterSpiderPorts } from '../../application/monster-spider.js';
import { attackSpider, moveSpider } from '../../features/monsters/spider.js';
export const id = 'entities/monsters/蜘蛛怪物';

export function install($game) {
  // Original statement 302, HTML line 15654
  $game.addInitializer(302, function () {
    $game.initialize(
      '蜘蛛怪物',
      class 蜘蛛怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.蜘蛛怪物,
            类型: '蜘蛛怪物',
            基础生命值: 28 + (配置.强化 ? 12 : 0),
            基础攻击力: 4 + (配置.强化 ? 2 : 0),
            移动率: 0.8,
            掉落物: new (entityContent($game).types.渔网)({ 数量: 2 }),
            掉落概率: 0.4,
            基础攻击范围: 1,
            ...配置,
          });
          this.喷吐冷却 = 配置.喷吐冷却 ?? 3 - (配置.强化 ? 1 : 0);
          this.喷吐冷却剩余 = 配置.喷吐冷却剩余 ?? 0;
        }

        尝试移动() {
          const ports = getLocalMonsterSpiderPorts($game);
          moveSpider(ports.actor, this, ports, () => super.尝试移动(ports.actor));
        }

        尝试攻击() {
          const ports = getLocalMonsterSpiderPorts($game);
          return attackSpider(ports.actor, this, ports, () => super.尝试攻击(ports.actor));
        }
      },
    );
  });
}
