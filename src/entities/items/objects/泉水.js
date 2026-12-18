/**
 * entities/items/objects/泉水
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import { registerWorldSpringWaterType } from '../../../application/world-actor-spring-water.js';
export const id = 'entities/items/objects/泉水';

import {
  markLocalSpringWaterInteractionTarget,
  useSpringWaterForRuntime,
} from '../../../application/item-spring-water.js';

export function install($game) {
  // Original statement 394, HTML line 26321
  $game.addInitializer(394, function () {
    $game.initialize(
      '泉水',
      class 泉水 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '生命之泉',
            图标: entityContent($game).state.render.图标映射.泉水,
            品质: 4,
            颜色索引: 1,
            能否拾起: false,
            阻碍怪物: false,
            是否正常物品: false,
            效果描述: '互动一次即可完全恢复生命和能量。',
            ...配置,
            数据: {
              已使用: false,
              ...(配置.数据 instanceof Map ? Object.fromEntries(配置.数据) : 配置.数据),
            },
          });
          if (this.自定义数据.get('已使用') === true) this.效果描述 = '泉水已经干涸了。';
          markLocalSpringWaterInteractionTarget(this, 泉水.prototype, $game);
        }

        使用(actor = null) {
          return useSpringWaterForRuntime($game, this, actor);
        }

        尝试互动(actor = null) {
          return useSpringWaterForRuntime($game, this, actor);
        }

        static {
          registerWorldSpringWaterType($game, this);
        }
      },
    );
  });
}
