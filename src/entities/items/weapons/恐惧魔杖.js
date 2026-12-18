import { entityContent } from '../../../application/entity-content-context.js';
import { resolveWeaponContext } from '../../../application/weapon-domain.js';
import { useFearWand } from '../../../features/combat/fear-wand.js';
import { formatSpecialWeaponTooltip } from '../../../ui/items/weapon-presentation.js';

/**
 * entities/items/weapons/恐惧魔杖
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/恐惧魔杖';

export function install($game) {
  // Original statement 409, HTML line 27991
  $game.addInitializer(409, function () {
    $game.initialize(
      '恐惧魔杖',
      class 恐惧魔杖 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '恐惧魔杖',
            图标: entityContent($game).state.render.图标映射.恐惧魔杖,
            品质: 3,
            基础攻击力: 1,
            冷却回合: 5,
            攻击范围: 4,
            耐久: 配置?.耐久 || 40,
            强化: 配置?.强化 || false,
            效果描述: '使周围的非首领怪物陷入恐惧，远离施法者。',
            攻击目标数: 99,
            不可破坏: 配置?.不可破坏 || false,
            附魔: 配置?.数据?.附魔 || [],
            数据: {
              恐惧持续时间: 3 + (配置?.强化 ? 2 : 0),
              ...配置.数据,
            },
          });
        }

        使用(目标怪物列表, 目标路径, 使用者 = undefined) {
          const scope = resolveWeaponContext(this, $game);
          if (使用者 === undefined) 使用者 = scope.ports.getPlayer();
          return useFearWand(this, 使用者, scope);
        }

        获取提示() {
          return formatSpecialWeaponTooltip(
            this,
            () => super.获取提示(),
            (item) => [
              `恐惧范围：周围 ${item.最终攻击范围} 格`,
              `恐惧持续：${item.自定义数据.get('恐惧持续时间')} 回合`,
            ],
          );
        }
      },
    );
  });
}
