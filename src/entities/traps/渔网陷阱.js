import { entityContent } from '../../application/entity-content-context.js';
import {
  collectFishingNetTrapForRuntime,
  removeWebItemForRuntime,
  updateFishingNetTrapForRuntime,
} from '../../application/item-webs.js';

/** entities/traps/渔网陷阱: registrations grouped by their actual responsibility. */
export const id = 'entities/traps/渔网陷阱';

export function install($game) {
  // Original statement 463, HTML line 31916
  $game.addInitializer(463, function () {
    $game.initialize(
      '渔网陷阱',
      class 渔网陷阱 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '陷阱',
            名称: '渔网陷阱',
            图标: entityContent($game).state.render.图标映射.渔网陷阱,
            品质: 2,
            颜色索引: 3,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: false,
            效果描述: '黏糊糊的渔网，能缠住敌人。',
            数据: {
              倒计时: 999,
              爆炸时间: 999,
              牵制回合: 5,
            },
            ...配置,
          });
        }
        当被收集(进入者) {
          return collectFishingNetTrapForRuntime($game, 进入者, this);
        }
        更新倒计时() {
          return updateFishingNetTrapForRuntime($game, this);
        }
        移除自身() {
          return removeWebItemForRuntime($game, this);
        }
      },
    );
  });
}
