import { entityContent } from '../../../application/entity-content-context.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { registerWeaponMethods } from '../../../application/weapon-domain.js';
import {
  findBoomerangTargetForRuntime,
  getBoomerangPathForRuntime,
  useBoomerangForRuntime,
} from '../../../application/boomerang.js';
import { getBoomerangWeaponMethods } from '../../../features/combat/boomerang.js';

/**
 * entities/items/weapons/回旋镖
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/回旋镖';

export function install($game) {
  // Original statement 380, HTML line 24709
  $game.addInitializer(380, function () {
    $game.initialize(
      '回旋镖',
      class 回旋镖 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '回旋镖',
            图标: entityContent($game).state.render.图标映射.回旋镖,
            品质: 2,
            基础攻击力: 4,
            冷却回合: 2,
            攻击范围: 5 + (配置?.强化 ? 2 : 0),
            耐久: 配置?.耐久 || 60,
            强化: 配置?.强化 || false,
            效果描述: '沿直线投掷固定距离后返回，对路径上的敌人造成两次伤害。会被墙壁阻挡。',
            攻击目标数: 5,
            不可破坏: 配置?.不可破坏 || false,
            附魔: 配置?.数据?.附魔 || [],
            数据: {
              ...配置.数据,
            },
          });
          registerLocalPlayerItemUse($game, this, 回旋镖.prototype.使用, 'actor-position');
        }
        获取固定距离轴向路径(startX, startY, targetX, targetY) {
          return getBoomerangPathForRuntime($game, this, startX, startY, targetX, targetY);
        }

        寻找直线方向目标(使用者) {
          return findBoomerangTargetForRuntime($game, this, 使用者);
        }
        使用(目标怪物列表, 目标路径, 使用者 = undefined, actor) {
          return useBoomerangForRuntime($game, this, actor, 目标怪物列表, 目标路径, 使用者);
        }

        static {
          registerWeaponMethods($game, this, getBoomerangWeaponMethods());
        }

        获取提示() {
          return super.获取提示();
        }
      },
    );
  });
}
