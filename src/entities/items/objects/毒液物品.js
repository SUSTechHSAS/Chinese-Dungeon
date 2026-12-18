/**
 * entities/items/objects/毒液物品
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import {
  collectPoisonLiquidForRuntime,
  getPoisonLiquidColorForRuntime,
  getPoisonLiquidColorTableForRuntime,
  registerPoisonLiquidForRuntime,
  removePoisonLiquidForRuntime,
  updatePoisonLiquidForRuntime,
} from '../../../application/poison-liquid.js';
import { getPoisonLiquidTooltip } from '../../../ui/items/poison-liquid-tooltip.js';
export const id = 'entities/items/objects/毒液物品';

export function install($game) {
  // Original statement 476, HTML line 32895
  $game.addInitializer(476, function () {
    $game.initialize(
      '毒液物品',
      class 毒液物品 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '毒液',
            图标: entityContent($game).state.render.图标映射.毒液,
            品质: 1,
            颜色索引: entityContent($game).data.效果名称编号映射.中毒,
            最大堆叠数量: 1,
            能否拾起: true,
            阻碍怪物: false,
            是否正常物品: false,
            是否为隐藏物品: false,
            效果描述: '一滩剧毒的液体，接触会中毒。',
            数据: {
              倒计时: 配置.倒计时 || 5 + (配置.强化 ? 3 : 0),
              爆炸时间: 5 + (配置.强化 ? 3 : 0),
              中毒强度: 1 + (配置.强化 ? 2 : 0),
              中毒持续: 4,
              ...配置.数据,
            },
            ...配置,
          });
          registerPoisonLiquidForRuntime($game, this, 配置);
        }

        使用() {
          return false;
        }

        当被收集(进入者, actor) {
          return collectPoisonLiquidForRuntime($game, 进入者, actor, this);
        }

        更新倒计时() {
          return updatePoisonLiquidForRuntime($game, this);
        }

        移除自身() {
          return removePoisonLiquidForRuntime($game, this);
        }

        获取提示() {
          return getPoisonLiquidTooltip(this);
        }

        获取毒液颜色() {
          return getPoisonLiquidColorForRuntime($game, this);
        }

        get 颜色表() {
          return getPoisonLiquidColorTableForRuntime($game);
        }
      },
    );
  });
}
