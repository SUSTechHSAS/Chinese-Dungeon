import { entityContent } from '../../../application/entity-content-context.js';
import {
  markLocalPlacedObstacleInteractionTarget,
  reclaimLocalPlacedObstacle,
} from '../../../application/obstacles.js';

/**
 * entities/items/objects/已放置的障碍物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/已放置的障碍物';

export function install($game) {
  // Original statement 426, HTML line 29336
  $game.addInitializer(426, function () {
    $game.initialize(
      '已放置的障碍物',
      class 已放置的障碍物 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '障碍物',
            图标: entityContent($game).state.render.图标映射.障碍物,
            品质: 1,
            颜色索引: 4,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: true,
            效果描述: '一个坚固的障碍物。',
            ...配置,
          });
          markLocalPlacedObstacleInteractionTarget(this, 已放置的障碍物.prototype);
        }

        尝试互动(actor = null) {
          return reclaimLocalPlacedObstacle($game, actor, this);
        }
      },
    );
  });
}
