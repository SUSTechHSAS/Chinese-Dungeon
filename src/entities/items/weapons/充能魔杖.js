import { entityContent } from '../../../application/entity-content-context.js';
import { runChargedWandForRuntime, useChargedWandWithScope } from '../../../application/charged-wand.js';
import { registerWeaponMethods } from '../../../application/weapon-domain.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';

/**
 * entities/items/weapons/充能魔杖
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/充能魔杖';

export function install($game) {
  // Original statement 465, HTML line 32007
  $game.addInitializer(465, function () {
    $game.initialize(
      '充能魔杖',
      class 充能魔杖 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '充能魔杖',
            图标: entityContent($game).state.render.图标映射.充能魔杖,
            品质: 4,
            基础攻击力: 0,
            冷却回合: 10,
            攻击范围: 10,
            耐久: 配置?.耐久 || 30,
            强化: 配置?.强化 || false,
            效果描述: '消耗大量能量释放强大的魔法。',
            数据: { 能量消耗: 80 - (配置.强化 ? 20 : 0) },
            ...配置,
          });
          registerLocalPlayerItemUse($game, this, 充能魔杖.prototype.使用, 'default');
        }
        使用(目标怪物列表, 目标路径, 使用者, actor) {
          return runChargedWandForRuntime($game, actor, this, '使用', 目标怪物列表, 目标路径, 使用者);
        }
        执行爆炸(actor) {
          return runChargedWandForRuntime($game, actor, this, '执行爆炸');
        }
        召唤植物(actor) {
          return runChargedWandForRuntime($game, actor, this, '召唤植物');
        }
        大同(actor) {
          return runChargedWandForRuntime($game, actor, this, '大同');
        }
        分散(actor) {
          return runChargedWandForRuntime($game, actor, this, '分散');
        }
        static {
          registerWeaponMethods($game, this, {
            使用: (scope, targets, paths, user) =>
              useChargedWandWithScope($game, scope, targets, paths, user),
          });
        }
      },
    );
  });
}
