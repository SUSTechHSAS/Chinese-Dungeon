import { entityContent } from '../../../application/entity-content-context.js';
import {
  useTrackingWindMissileForRuntime,
  useTrackingWindMissileWithScope,
} from '../../../application/item-tracking-wind-missile.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { registerWeaponMethods } from '../../../application/weapon-domain.js';

/**
 * entities/items/weapons/追踪风弹
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/追踪风弹';

export function install($game) {
  // Original statement 393, HTML line 26283
  $game.addInitializer(393, function () {
    $game.initialize(
      '追踪风弹',
      class 追踪风弹 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '追踪风弹',
            图标: entityContent($game).state.render.图标映射.追踪风弹,
            品质: 3,
            颜色索引: 1,
            堆叠数量: 配置.数量 || 1,
            最大堆叠数量: 16,
            冷却回合: 1,
            攻击力: 0,
            攻击范围: 25,
            效果描述: '消耗品。发射一枚自动追踪敌人的气弹，命中后在3x3范围内造成眩晕。',
            ...配置,
          });
          registerLocalPlayerItemUse($game, this, 追踪风弹.prototype.使用, 'actor-position');
        }

        使用(目标怪物列表, 目标路径, 使用者, actor) {
          return useTrackingWindMissileForRuntime($game, this, actor, 使用者);
        }

        static {
          registerWeaponMethods($game, this, {
            使用: (scope, _targets, _paths, user) => useTrackingWindMissileWithScope($game, scope, user),
          });
        }
      },
    );
  });
}
