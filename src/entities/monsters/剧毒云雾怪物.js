import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterSpecialEffectsPorts } from '../../application/monster-special-effects.js';
import { releasePoisonCloud } from '../../features/monsters/special-effects.js';
/**
 * entities/monsters/剧毒云雾怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/monsters/剧毒云雾怪物';

export function install($game) {
  // Original statement 306, HTML line 16258
  $game.addInitializer(306, function () {
    $game.initialize(
      '剧毒云雾怪物',
      class 剧毒云雾怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.剧毒云雾怪物,
            类型: '剧毒云雾怪物',
            基础生命值: 25 + (配置.强化 ? 15 : 0),
            基础攻击力: 5 + (配置.强化 ? 2 : 0),
            移动率: 0.8,
            掉落物: new (entityContent($game).types.剧毒匕首)({ 数量: 1 }),
            掉落概率: 0.3,
            基础攻击范围: 1,
            ...配置,
          });
          this.毒云范围 = 配置.毒云范围 ?? 1 + (配置.强化 ? 1 : 0);
          this.毒云持续 = 配置.毒云持续 ?? 3 + (配置.强化 ? 1 : 0);
          this.毒云强度 = 配置.毒云强度 ?? 2 + (配置.强化 ? 1 : 0);
        }

        受伤(伤害, 来源 = null) {
          const 原始血量 = this.当前生命值;
          super.受伤(伤害, 来源);

          if (原始血量 > 0 && this.当前生命值 <= 0) {
            this.释放毒云();
          }
        }
        尝试移动(actor) {
          super.尝试移动(actor);
          return;
        }

        释放毒云() {
          const ports = getLocalMonsterSpecialEffectsPorts($game);
          releasePoisonCloud(ports.actor, this, ports);
        }
      },
    );
  });
}
