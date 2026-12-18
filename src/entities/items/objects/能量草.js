/**
 * entities/items/objects/能量草
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import { useEnergyGrassForRuntime } from '../../../application/item-energy-items.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';

export const id = 'entities/items/objects/能量草';

export function install($game) {
  // Original statement 508, HTML line 35859
  $game.addInitializer(508, function () {
    $game.initialize(
      '能量草',
      class 能量草 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '消耗品',
            名称: '能量草',
            图标: entityContent($game).state.render.图标映射.能量草,
            品质: 2,
            颜色索引: 1,
            堆叠数量: 配置.数量 || 1,
            最大堆叠数量: 16,
            效果描述: '使用后恢复50点能量。',
            ...配置,
          });
          registerLocalPlayerItemUse($game, this, 能量草.prototype.使用, 'actor-first');
        }

        使用(actor = null) {
          return useEnergyGrassForRuntime($game, this, actor);
        }
      },
    );
  });
}
