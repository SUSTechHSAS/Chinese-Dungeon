import { entityContent } from '../../../application/entity-content-context.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { useWarpGateForRuntime } from '../../../application/item-warp-gate.js';

/**
 * entities/items/objects/折跃门
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/折跃门';

export function install($game) {
  // Original statement 516, HTML line 36374
  $game.addInitializer(516, function () {
    $game.initialize(
      '折跃门',
      class 折跃门 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.折跃门,
            类型: '地形',
            名称: '折跃门',
            品质: 1,
            颜色索引: 2,
            能否拾起: false,
            是否正常物品: false,
            是否为隐藏物品: 配置.是否为隐藏物品 !== undefined ? 配置.是否为隐藏物品 : true, // 默认为隐藏
            数据: {
              目标房间: 配置.目标房间 || null, // 目标房间的配置
            },
          });
          registerLocalPlayerItemUse($game, this, 折跃门.prototype.使用, 'actor-first');
        }

        使用(actor = null) {
          return useWarpGateForRuntime($game, this, actor);
        }
      },
    );
  });
}
