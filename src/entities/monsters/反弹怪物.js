/**
 * entities/monsters/反弹怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/monsters/反弹怪物';
import { getLocalMonsterSpecialEffectsPorts } from '../../application/monster-special-effects.js';
import {
  reactReflectMonsterAttack,
  updateReflectMonsterDamage,
} from '../../features/monsters/special-effects.js';

export function install($game) {
  // Original statement 301, HTML line 15587
  $game.addInitializer(301, function () {
    $game.initialize(
      '反弹怪物',
      class 反弹怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.反弹怪物,
            类型: '反弹怪物',
            基础生命值: 30 + (配置.强化 ? 10 : 0),
            基础攻击力: 6,
            移动率: 0.7,
            掉落物: new (entityContent($game).types.钢制板甲)({ 强化: true }),
            掉落概率: 0.2,
            ...配置,
          });
          this.当前反弹伤害 = 配置.当前反弹伤害 ?? 6;
        }

        get 攻击力() {
          return this.当前反弹伤害;
        }

        受伤(伤害, 来源 = null) {
          updateReflectMonsterDamage(this, 伤害);
          super.受伤(伤害, 来源);
        }

        尝试攻击() {
          const ports = getLocalMonsterSpecialEffectsPorts($game);
          return reactReflectMonsterAttack(ports.actor, this, ports, () => super.尝试攻击(ports.actor));
        }
      },
    );
  });
}
