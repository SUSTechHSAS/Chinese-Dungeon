import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterThiefAttackPorts } from '../../application/monster-thief.js';
import { settleLocalThiefDeathForRuntime } from '../../application/monster-thief-death.js';
import { attemptThiefAttack } from '../../features/monsters/thief-steal.js';
/**
 * entities/monsters/盗贼怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/monsters/盗贼怪物';

export function install($game) {
  // Original statement 304, HTML line 15797
  $game.addInitializer(304, function () {
    $game.initialize(
      '盗贼怪物',
      class 盗贼怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.盗贼怪物,
            类型: '盗贼怪物',
            基础生命值: 25 + (配置.强化 ? 10 : 0),
            基础攻击力: 4 + (配置.强化 ? 1 : 0),
            移动率: 0.8,
            基础移动距离: 2,
            掉落物: new (entityContent($game).types.神偷手)({}),
            掉落概率: 0.3,
            跟踪距离: 20,
            ...配置,
          });
          this.偷窃几率 = 配置.偷窃几率 ?? 0.5 + (配置.强化 ? 0.2 : 0);
          this.偷窃武器几率 = 配置.偷窃武器几率 ?? 0.15 + (配置.强化 ? 0.1 : 0);
          this.偷窃装备几率 = 配置.偷窃装备几率 ?? 0.15 + (配置.强化 ? 0.1 : 0);
          this.偷到的金币 = 0;
          this.偷到的武器列表 = [];
        }

        尝试攻击(actor) {
          return attemptThiefAttack(actor, this, getLocalMonsterThiefAttackPorts($game, actor), () =>
            super.尝试攻击(actor),
          );
        }

        受伤(伤害, 来源 = null) {
          const 原始血量 = this.当前生命值;
          super.受伤(伤害, 来源);

          if (原始血量 > 0 && this.当前生命值 <= 0) {
            settleLocalThiefDeathForRuntime($game, this, 原始血量);
          }
        }
      },
    );
  });
}
