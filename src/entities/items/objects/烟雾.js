/**
 * entities/items/objects/烟雾
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import {
  registerSmokeTimerForRuntime,
  removeSmokeForRuntime,
  updateSmokeForRuntime,
} from '../../../application/smoke-lifecycle.js';
export const id = 'entities/items/objects/烟雾';

export function install($game) {
  // Original statement 491, HTML line 34508
  $game.addInitializer(491, function () {
    $game.initialize(
      '烟雾',
      class 烟雾 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '烟雾',
            图标: entityContent($game).state.render.图标映射.烟雾,
            品质: 1,
            颜色索引: 5,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: false,
            效果描述: '浓厚的烟雾，可以隐藏身形。',
            ...配置,
            数据: {
              倒计时: 配置.倒计时 || 10,
              爆炸时间: 配置.倒计时 || 10,
            },
          });
          registerSmokeTimerForRuntime($game, this);
        }

        更新倒计时() {
          return updateSmokeForRuntime($game, this);
        }

        移除自身() {
          return removeSmokeForRuntime($game, this);
        }
      },
    );
  });
}
