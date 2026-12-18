import { entityContent } from '../../../application/entity-content-context.js';
import { useLocalPortableObstacle } from '../../../application/obstacles.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';

/**
 * entities/items/objects/便携障碍物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/便携障碍物';

export function install($game) {
  // Original statement 425, HTML line 29310
  $game.addInitializer(425, function () {
    $game.initialize(
      '便携障碍物',
      class 便携障碍物 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '工具',
            名称: '便携障碍物',
            图标: entityContent($game).state.render.图标映射.障碍物,
            品质: 1,
            颜色索引: 4,
            堆叠数量: 配置.数量 || Math.ceil(7 * entityContent($game).state.game.prng.call(void 0)),
            效果描述: '点击使用后，在地图上点击一次以放置。只能在障碍物本格回收。',
            ...配置,
          });
          registerLocalPlayerItemUse($game, this, 便携障碍物.prototype.使用, 'actor-first');
        }

        使用(actor = null) {
          return useLocalPortableObstacle($game, actor);
        }
      },
    );
  });
}
