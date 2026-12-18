import { entityContent } from '../../../application/entity-content-context.js';
import { resolveWeaponContext } from '../../../application/weapon-domain.js';
import { applyVampiricRecovery } from '../../../features/combat/weapon-life-steal.js';

/**
 * entities/items/weapons/吸血剑
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/吸血剑';

export function install($game) {
  // Original statement 332, HTML line 20771
  $game.addInitializer(332, function () {
    $game.initialize(
      '吸血剑',
      class 吸血剑 extends entityContent($game).types.武器类 {
        constructor(配置) {
          super({
            名称: '吸血剑',
            图标: entityContent($game).state.render.图标映射.吸血剑,
            品质: 2,
            基础攻击力: 6,
            冷却回合: 3,
            攻击范围: 1,
            耐久: 配置?.耐久 || 80,
            强化: 配置?.强化 || false,
            效果描述: `${(0.7 * 100).toFixed(0)}%概率吸取造成伤害${(0.25 * 100).toFixed(0)}%的生命。`,
            不可破坏: 配置?.不可破坏 || false,
            附魔: 配置?.数据?.附魔 || [],
            fusedBuffs: 配置?.数据?.fusedBuffs || [],
            数据: {
              吸血概率: 0.7,
              吸血比例: 0.25,
              ...(配置?.数据 || {}),
            },
          });
        }

        使用(目标怪物列表, 目标路径) {
          const scope = resolveWeaponContext(this, $game);
          const 总有效伤害 = super.使用(目标怪物列表, 目标路径); // 调用父类，它会处理暴击、击退等
          return applyVampiricRecovery(this, 总有效伤害, scope);
        }
      },
    );
  });
}
