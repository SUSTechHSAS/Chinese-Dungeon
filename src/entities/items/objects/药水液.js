import { entityContent } from '../../../application/entity-content-context.js';
import { updatePotionLiquidForRuntime } from '../../../application/bucket-liquids.js';

/**
 * entities/items/objects/药水液
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/药水液';

export function install($game) {
  // Original statement 521, HTML line 37178
  $game.addInitializer(521, function () {
    $game.initialize(
      '药水液',
      class 药水液 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '药水液',
            图标: '≈',
            品质: 1,
            颜色索引: 配置.颜色索引 ?? 0,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: false,
            是否为隐藏物品: true,
            数据: {
              倒计时: 999,
              扩散计数: 0,
              扩散间隔: 1,
              最大扩散距离: 4 + (配置.强化 ? 3 : 0),
              当前扩散距离: 0,
              药水数据: 配置.药水数据,
              ...配置.数据,
            },
            ...配置,
          });
          if (!entityContent($game).state.world.所有计时器.some((t) => t.唯一标识 === this.唯一标识)) {
            entityContent($game).state.world.所有计时器.push(this);
          }
        }

        更新倒计时() {
          return updatePotionLiquidForRuntime($game, this);
        }
      },
    );
  });
}
