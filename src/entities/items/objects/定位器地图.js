/**
 * entities/items/objects/定位器地图
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/objects/定位器地图';

export function install($game) {
  // Original statement 489, HTML line 34415
  $game.addInitializer(489, function () {
    $game.initialize(
      '定位器地图',
      class 定位器地图 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            名称: '定位器地图',
            图标: entityContent($game).state.render.图标映射.定位器地图,
            品质: 1,
            颜色索引: 0,
            效果描述: '装备后，可为你寻找下楼楼梯的位置。',
            强化: false,
            ...配置,
          });
        }
        使用() {
          return false;
        }
      },
    );
  });
}
