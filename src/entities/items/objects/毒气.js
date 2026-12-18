/**
 * entities/items/objects/毒气
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import {
  collectPoisonGasForRuntime,
  getPoisonGasColorForRuntime,
  getPoisonGasColorTableForRuntime,
  removePoisonGasForRuntime,
  updatePoisonGasForRuntime,
} from '../../../application/poison-gas.js';
export const id = 'entities/items/objects/毒气';

export function install($game) {
  // Original statement 437, HTML line 30145
  $game.addInitializer(437, function () {
    $game.initialize(
      '毒气',
      class 毒气 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '毒气',
            图标: entityContent($game).state.render.图标映射.毒气,
            品质: 1,
            颜色索引: entityContent($game).data.效果名称编号映射.中毒,
            能否拾起: true,
            是否正常物品: false,
            阻碍怪物: false,
            效果描述: '一片弥漫的毒气，接触的生物会中毒。',
            数据: {
              倒计时: 配置.倒计时 || 8 + (配置.强化 ? 4 : 0),
              来源: 配置.来源 || '玩家',
              爆炸时间: 配置.爆炸时间 || 8 + (配置.强化 ? 4 : 0),
              中毒强度: 配置.中毒强度 || 2 + (配置.强化 ? 1 : 0),
              中毒持续: 配置.中毒持续 || 5,
            },
            ...配置,
          });
        }

        当被收集(进入者, actor) {
          return collectPoisonGasForRuntime($game, 进入者, actor, this);
        }

        更新倒计时() {
          return updatePoisonGasForRuntime($game, this);
        }

        移除自身() {
          return removePoisonGasForRuntime($game, this);
        }

        获取毒气颜色() {
          return getPoisonGasColorForRuntime($game, this);
        }

        get 颜色表() {
          return getPoisonGasColorTableForRuntime($game);
        }
      },
    );
  });
}
