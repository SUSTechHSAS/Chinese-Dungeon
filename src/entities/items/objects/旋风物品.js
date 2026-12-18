import { entityContent } from '../../../application/entity-content-context.js';
import {
  collectTornadoItemForRuntime,
  removeTornadoItemForRuntime,
  triggerTornadoItemForRuntime,
  updateTornadoItemForRuntime,
} from '../../../application/item-tornado.js';

/**
 * entities/items/objects/旋风物品
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/旋风物品';

export function install($game) {
  // Original statement 359, HTML line 22894
  $game.addInitializer(359, function () {
    $game.initialize(
      '旋风物品',
      class 旋风物品 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '旋风气流',
            图标: entityContent($game).state.render.图标映射.旋风物品,
            品质: 1,
            颜色索引: 1,
            最大堆叠数量: 1,
            能否拾起: false, // 不能主动拾取
            阻碍怪物: false, // 怪物可以穿过
            效果描述: '不稳定的气流，接触会头晕。',
            数据: {
              倒计时: 5, // 存在5回合
              爆炸时间: 5, // 同上，用于计时器
              眩晕回合: 2,
            },
            ...配置, // 允许覆盖默认配置
          });
        }

        使用() {
          return false;
        }

        触发爆炸() {
          return triggerTornadoItemForRuntime($game, this);
        }

        当被收集(进入者, actor = null) {
          return collectTornadoItemForRuntime($game, this, 进入者, actor);
        }

        移除自身() {
          return removeTornadoItemForRuntime($game, this);
        }

        更新倒计时() {
          return updateTornadoItemForRuntime($game, this);
        }
      },
    );
  });
}
