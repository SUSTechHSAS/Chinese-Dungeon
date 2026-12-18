import { entityContent } from '../../../application/entity-content-context.js';
import { registerWeaponMethods, resolveWeaponScope } from '../../../application/weapon-domain.js';
import {
  findPiercingArrowTarget,
  getPiercingArrowPath,
  usePiercingArrow,
} from '../../../features/combat/piercing-arrow.js';
import { triggerArrowEnchantments } from '../../../features/enchantments/weapon-fire.js';

/**
 * entities/items/weapons/穿云箭
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/穿云箭';

export function install($game) {
  // Original statement 383, HTML line 25416
  $game.addInitializer(383, function () {
    $game.initialize(
      '穿云箭',
      class 穿云箭 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '穿云箭',
            图标: entityContent($game).state.render.图标映射.穿云箭,
            品质: 2,
            基础攻击力: 5,
            冷却回合: 3,
            攻击范围: 8 + (配置?.强化 ? 2 : 0),
            耐久: 配置?.耐久 || 50,
            强化: 配置?.强化 || false,
            效果描述: '射出一支能够穿透多个敌人的箭矢，飞行固定距离。',
            攻击目标数: 3 + (配置?.强化 ? 1 : 0),
            不可破坏: 配置?.不可破坏 || false,
            附魔: 配置?.数据?.附魔 || [],
            数据: {
              ...配置.数据,
            },
          });
        }

        寻找直线方向目标(使用者) {
          return findPiercingArrowTarget(resolveWeaponScope(this, $game), 使用者);
        }

        获取固定距离直线路径(startX, startY, targetX, targetY) {
          return getPiercingArrowPath(resolveWeaponScope(this, $game), startX, startY, targetX, targetY);
        }

        使用(目标怪物列表, 目标路径, 使用者 = undefined) {
          return usePiercingArrow(resolveWeaponScope(this, $game), 使用者);
        }

        触发通用附魔(目标怪物列表) {
          triggerArrowEnchantments(resolveWeaponScope(this, $game), 目标怪物列表);
        }

        static {
          registerWeaponMethods($game, this, {
            寻找直线方向目标: findPiercingArrowTarget,
            获取固定距离直线路径: getPiercingArrowPath,
            使用: (scope, _targets, _paths, user) => usePiercingArrow(scope, user),
            触发通用附魔: triggerArrowEnchantments,
          });
        }
      },
    );
  });
}
