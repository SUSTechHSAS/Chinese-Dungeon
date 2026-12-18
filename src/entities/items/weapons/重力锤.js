import { entityContent } from '../../../application/entity-content-context.js';
import { registerWeaponMethods, resolveWeaponScope } from '../../../application/weapon-domain.js';
import { useGravityHammer } from '../../../features/combat/gravity-hammer.js';
import { formatSpecialWeaponTooltip } from '../../../ui/items/weapon-presentation.js';

/**
 * entities/items/weapons/重力锤
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/重力锤';

export function install($game) {
  // Original statement 358, HTML line 22604
  $game.addInitializer(358, function () {
    $game.initialize(
      '重力锤',
      class 重力锤 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '重力锤',
            图标: entityContent($game).state.render.图标映射.重力锤,
            品质: 4,
            基础攻击力: 12,
            冷却回合: 11,
            攻击范围: 3 + (配置.强化 ? 2 : 0),
            耐久: 配置?.耐久 || 60,
            强化: 配置?.强化 || false,
            效果描述: '猛击地面，将范围内的敌人拉向自己，然后造成范围伤害。',
            攻击目标数: 99,
            不可破坏: 配置?.不可破坏 || false,
            附魔: 配置?.数据?.附魔 || [],
            数据: {
              伤害范围: 1 + (配置.强化 ? 2 : 0),
              ...配置.数据,
            },
          });
        }

        使用(目标怪物列表, 目标路径, 使用者 = undefined) {
          return useGravityHammer(resolveWeaponScope(this, $game, ['getSetTimeout']), 目标怪物列表, 使用者);
        }

        获取提示() {
          return formatSpecialWeaponTooltip(
            this,
            () => super.获取提示(),
            (item) => [`震击范围：周围 ${item.自定义数据.get('伤害范围')} 格`],
          );
        }

        static {
          registerWeaponMethods($game, this, {
            使用: (scope, targets, _paths, user) => useGravityHammer(scope, targets, user),
          });
        }
      },
    );
  });
}
