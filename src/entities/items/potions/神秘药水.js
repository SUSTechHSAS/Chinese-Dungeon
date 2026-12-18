import { entityContent } from '../../../application/entity-content-context.js';
import { resolvePotionContext } from '../../../application/potion-context.js';
import { useMysteryPotion } from '../../../features/items/mystery-potion.js';
import { formatMysteryPotionTooltip } from '../../../ui/items/mystery-potion-tooltip.js';
/**
 * entities/items/potions/神秘药水
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/potions/神秘药水';

export function install($game) {
  // Original statement 345, HTML line 21370
  $game.addInitializer(345, function () {
    $game.initialize(
      '神秘药水',
      class 神秘药水 extends entityContent($game).types.药水类 {
        constructor(配置) {
          super({
            名称: '神秘药水',

            品质: 1,
            效果描述: '饮用后会发生一些...意想不到的事。',
            堆叠数量: 配置.数量 || 1,
            强化: 配置.强化 || false,

            持续时间: 配置.持续时间 ?? 3 + Math.floor(entityContent($game).state.game.prng.call(void 0) * 8),
            ...配置,
            图标: entityContent($game).state.render.图标映射.神秘药水,
          });
        }

        使用() {
          return useMysteryPotion(this, resolvePotionContext($game, this));
        }

        获取提示() {
          return formatMysteryPotionTooltip(() => super.获取提示());
        }
      },
    );
  });
}
