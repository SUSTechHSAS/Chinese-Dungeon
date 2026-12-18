import { entityContent } from '../../application/entity-content-context.js';
import {
  attackTornadoMaster,
  damageTornadoMasterOnDeath,
  moveTornadoMaster,
  summonTornado,
} from '../../features/monsters/tornado-minions.js';
import { getLocalTornadoPorts } from '../../application/monster-tornado.js';

/**
 * entities/monsters/旋风怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/monsters/旋风怪物';

export function install($game) {
  // Original statement 316, HTML line 17771
  $game.addInitializer(316, function () {
    $game.initialize(
      '旋风怪物',
      class 旋风怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.旋风怪物,
            类型: '旋风怪物',
            基础生命值: 38 + (配置.强化 ? 18 : 0),
            基础攻击力: 3 + (配置.强化 ? 1 : 0), // 直接攻击力不高
            移动率: 0.75,
            掉落物: new (entityContent($game).types.追踪风弹)({
              数量: Math.floor(entityContent($game).state.game.prng.call(void 0) * 10) + 5,
              强化: 配置.强化,
            }),
            掉落概率: 0.6,
            基础攻击范围: 1, // 主要靠旋风
            跟踪距离: 15,
            ...配置,
          });
          this.召唤冷却 = 配置.召唤冷却 ?? 4 + (配置.强化 ? -1 : 0); // 召唤间隔
          this.召唤冷却剩余 =
            配置.召唤冷却剩余 ??
            Math.floor(entityContent($game).state.game.prng.call(void 0) * (this.召唤冷却 + 1));
          this.最大召唤物数量 = 配置.最大召唤物数量 ?? 1 + (配置.强化 ? 1 : 0); // 同时存在的旋风数量
          this.当前召唤物列表 = [];
          this.召唤物类 = entityContent($game).types.旋风; // 召唤旋风怪物
        }

        尝试移动() {
          const ports = getLocalTornadoPorts($game);
          moveTornadoMaster(
            ports.actor,
            this,
            ports,
            () => this.尝试召唤(),
            () => super.尝试移动(ports.actor),
          );
        }

        尝试召唤() {
          const ports = getLocalTornadoPorts($game);
          return summonTornado(ports.actor, this, ports);
        }

        // 可以保留基础攻击，或者让它完全依赖旋风
        尝试攻击() {
          const ports = getLocalTornadoPorts($game);
          return attackTornadoMaster(() => super.尝试攻击(ports.actor));
        }

        受伤(伤害, 来源 = null) {
          damageTornadoMasterOnDeath(this, () => super.受伤(伤害, 来源));
        }
      },
    );
  });
}
