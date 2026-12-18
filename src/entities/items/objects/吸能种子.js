/**
 * entities/items/objects/吸能种子
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import { useAbsorbingEnergySeedForRuntime } from '../../../application/item-energy-items.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';

export const id = 'entities/items/objects/吸能种子';

export function install($game) {
  // Original statement 507, HTML line 35796
  $game.addInitializer(507, function () {
    $game.initialize(
      '吸能种子',
      class 吸能种子 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '消耗品',
            名称: '吸能种子',
            图标: entityContent($game).state.render.图标映射.种子,
            品质: 2,
            颜色索引: 1,
            堆叠数量: 配置.数量 || 1,
            最大堆叠数量: 16,
            效果描述: '消耗至多50点能量，将其转化为能量草存入背包。',
            ...配置,
          });
          registerLocalPlayerItemUse($game, this, 吸能种子.prototype.使用, 'actor-first');
        }

        使用(actor = null) {
          return useAbsorbingEnergySeedForRuntime($game, this, actor);
        }
      },
    );
  });
}
