import { entityContent } from '../../application/entity-content-context.js';
import {
  collectWebItemForRuntime,
  initializeWebItemForRuntime,
  removeWebItemForRuntime,
  updateWebItemForRuntime,
} from '../../application/item-webs.js';

/** entities/traps/蛛网: registrations grouped by their actual responsibility. */
export const id = 'entities/traps/蛛网';

export function install($game) {
  // Original statement 462, HTML line 31864
  $game.addInitializer(462, function () {
    $game.initialize(
      '蛛网',
      class 蛛网 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '陷阱',
            名称: '蛛网',
            图标: entityContent($game).state.render.图标映射.蛛网,
            品质: 1,
            颜色索引: 5,
            能否拾起: true,
            是否正常物品: false,
            阻碍怪物: false,
            效果描述: '黏糊糊的蛛网，能缠住敌人。',
            数据: {
              倒计时: 15 + (配置.强化 ? 10 : 0),
              爆炸时间: 15 + (配置.强化 ? 10 : 0),
              牵制回合: 3 + (配置.强化 ? 1 : 0),
            },
            ...配置,
          });
          initializeWebItemForRuntime($game, this, 配置);
        }
        当被收集(进入者, actor = null) {
          return collectWebItemForRuntime($game, this, 进入者, actor);
        }
        更新倒计时() {
          return updateWebItemForRuntime($game, this);
        }
        移除自身() {
          return removeWebItemForRuntime($game, this);
        }
      },
    );
  });
}
