import { entityContent } from '../../../application/entity-content-context.js';
import { resolvePotionContext } from '../../../application/potion-context.js';
import { useAcidPotion, applyAcidPotion } from '../../../features/items/acid-potion.js';
import { corrodePotionEquipment } from '../../../features/items/equipment-corrosion.js';
/**
 * entities/items/potions/硫酸药水
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/potions/硫酸药水';

export function install($game) {
  // Original statement 346, HTML line 21441
  $game.addInitializer(346, function () {
    $game.initialize(
      '硫酸药水',
      class 硫酸药水 extends entityContent($game).types.药水类 {
        constructor(配置) {
          super({
            名称: '硫酸药水',
            //图标: 图标映射.硫酸药水,
            效果类型: '腐蚀',
            品质: 3,
            持续时间: 5,
            效果强度: 2,
            效果描述: '腐蚀装备，或将弱小怪物腐蚀成普通怪物。',
            ...配置,
          });
        }

        使用() {
          return useAcidPotion(this, resolvePotionContext($game, this), () => super.使用());
        }

        对实体生效(实体, 强度 = null, 持续时间 = null) {
          return applyAcidPotion(this, 实体, 强度, 持续时间, resolvePotionContext($game, this));
        }

        应用效果() {
          const { actor, ports } = resolvePotionContext($game, this);
          return corrodePotionEquipment(actor, this, ports);
        }
      },
    );
  });
}
