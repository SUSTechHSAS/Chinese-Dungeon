import { entityContent } from '../../../application/entity-content-context.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import {
  useRocketLauncherForRuntime,
  useRocketLauncherWithScope,
} from '../../../application/rocket-launcher.js';
import { registerWeaponMethods } from '../../../application/weapon-domain.js';

/**
 * entities/items/weapons/火箭筒
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/火箭筒';

export function install($game) {
  // Original statement 352, HTML line 21819
  $game.addInitializer(352, function () {
    $game.initialize(
      '火箭筒',
      class 火箭筒 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '火箭筒',
            图标: entityContent($game).state.render.图标映射.火箭筒,
            品质: 4,
            基础攻击力: 0,
            冷却回合: 5,
            攻击范围: 8,
            耐久: 配置?.耐久 || 40,
            强化: 配置?.强化 || false,
            效果描述: '消耗背包中的炸弹或药水弹，射向视野内最近的怪物。',
            攻击目标数: 1,
            不可破坏: 配置?.不可破坏 || false,
            附魔: 配置?.数据?.附魔 || [],
            数据: {
              ...配置.数据,
            },
          });
          registerLocalPlayerItemUse($game, this, 火箭筒.prototype.使用, 'actor-position');
        }

        使用(目标怪物列表, 目标路径, 使用者 = undefined, actor) {
          return useRocketLauncherForRuntime($game, this, actor, 使用者);
        }

        static {
          registerWeaponMethods($game, this, {
            使用: (scope, _targets, _paths, user) => useRocketLauncherWithScope($game, scope, user),
          });
        }
      },
    );
  });
}
