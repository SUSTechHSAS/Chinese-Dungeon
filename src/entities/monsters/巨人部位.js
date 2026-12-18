/**
 * entities/monsters/巨人部位
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
import { shouldTickWorldSurvivalMonster } from '../../application/world-survival-stone.js';
import { getLocalMonsterGiantPorts } from '../../application/monster-giant.js';
import { applyEffectToGiantPart, damageGiantPart } from '../../features/monsters/giant-damage.js';

export const id = 'entities/monsters/巨人部位';

export function install($game) {
  // Original statement 291, HTML line 12848
  $game.addInitializer(291, function () {
    $game.initialize(
      '巨人部位',
      class 巨人部位 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.巨人部位,
            类型: '巨人部位',
            基础生命值: 9999,
            基础攻击力: 0,
            移动率: 0,
            掉落概率: 0,
            ...配置,
          });
          this.主体 = 配置.主体;
          this.状态 = entityContent($game).data.怪物状态.活跃;
        }
        get 当前生命值() {
          return this.主体 ? this.主体.当前生命值 : 0;
        }

        set 当前生命值(值) {
          if (this.主体) {
            this.主体.当前生命值 = 值;
          }
        }

        get 生命值() {
          return this.主体 ? this.主体.生命值 : 0;
        }

        尝试移动() {
          return;
        }
        尝试攻击() {
          return false;
        }

        受伤(伤害, 来源 = null) {
          if (shouldTickWorldSurvivalMonster($game, this) === false) return;
          const ports = getLocalMonsterGiantPorts($game);
          return damageGiantPart(ports.actor, this, 伤害, 来源, ports);
        }

        获得效果(效果) {
          if (shouldTickWorldSurvivalMonster($game, this) === false) return false;
          const ports = getLocalMonsterGiantPorts($game);
          return applyEffectToGiantPart(ports.actor, this, 效果, ports);
        }

        绘制血条(隐藏血条 = true) {
          return;
        }
      },
    );
  });
}
