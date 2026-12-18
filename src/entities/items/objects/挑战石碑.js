import { entityContent } from '../../../application/entity-content-context.js';
import {
  advanceSurvivalStone,
  rewardSurvivalStone,
  startSurvivalStone,
  tryInteractWithSurvivalStone,
} from '../../../application/survival-stone.js';

/**
 * entities/items/objects/挑战石碑
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/挑战石碑';

export function install($game) {
  // Original statement 377, HTML line 24151
  $game.addInitializer(377, function () {
    $game.initialize(
      '挑战石碑',
      class 挑战石碑 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '挑战石碑',
            图标: entityContent($game).state.render.图标映射.挑战石碑,
            品质: 4,
            颜色索引: 3,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: true,
            效果描述: '一座古老的石碑，散发着不祥的气息。互动以开始生存挑战。',
            数据: {
              已激活: false,
              当前波数: 0,
              自定义奖励: [],
            },
            ...配置,
          });
        }

        尝试互动() {
          return tryInteractWithSurvivalStone($game, this);
        }

        开始生存挑战() {
          return startSurvivalStone($game, this);
        }

        刷新生存挑战下一波(房间实例) {
          return advanceSurvivalStone($game, this, 房间实例);
        }

        发放奖励(波数) {
          return rewardSurvivalStone($game, this, 波数);
        }
      },
    );
  });
}
