import { entityContent } from '../../../application/entity-content-context.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { useEarthSlamHammerForRuntime } from '../../../application/earth-slam-hammer.js';
import {
  getEarthSlamStunChance,
  getEarthSlamWeaponMethods,
} from '../../../features/combat/earth-slam-hammer.js';
import { registerWeaponMethods } from '../../../application/weapon-domain.js';
import { getEarthSlamTooltip } from '../../../ui/items/earth-slam-tooltip.js';

/**
 * entities/items/weapons/大地猛击锤
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/大地猛击锤';

export function install($game) {
  // Original statement 382, HTML line 25259
  $game.addInitializer(382, function () {
    $game.initialize(
      '大地猛击锤',
      class 大地猛击锤 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '大地猛击锤',
            图标: entityContent($game).state.render.图标映射.大地猛击锤,
            品质: 3,
            基础攻击力: 10,
            冷却回合: 5,
            攻击范围: 2 + (配置?.强化 ? 2 : 0),
            耐久: 配置?.耐久 || 80,
            强化: 配置?.强化 || false,
            效果描述: '猛击地面，对自身周围小范围内的所有敌人造成伤害并有几率眩晕。',
            攻击目标数: 99,
            不可破坏: 配置?.不可破坏 || false,
            附魔: 配置?.数据?.附魔 || [],
            数据: {
              眩晕几率: 0.3,
              眩晕回合: 2,
              ...配置.数据,
            },
          });
          registerLocalPlayerItemUse($game, this, 大地猛击锤.prototype.使用, 'actor-position');
        }
        使用(目标怪物列表, 目标路径, 使用者 = undefined, actor) {
          return useEarthSlamHammerForRuntime($game, this, actor, 使用者);
        }
        static {
          registerWeaponMethods($game, this, getEarthSlamWeaponMethods());
        }
        get 眩晕几率() {
          return getEarthSlamStunChance(this);
        }
        获取提示() {
          return getEarthSlamTooltip(this, () => super.获取提示());
        }
      },
    );
  });
}
