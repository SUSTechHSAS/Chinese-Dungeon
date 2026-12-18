/**
 * entities/items/objects/照明弹光源
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/objects/照明弹光源';

import {
  removeFlareLightSourceForRuntime,
  updateFlareLightSourceForRuntime,
} from '../../../application/item-flare.js';

export function install($game) {
  // Original statement 367, HTML line 23502
  $game.addInitializer(367, function () {
    $game.initialize(
      '照明弹光源',
      class 照明弹光源 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '照明弹光源',
            图标: entityContent($game).state.render.图标映射.照明弹光源,
            能否拾起: false,
            是否正常物品: false,
            是否为隐藏物品: true,
            阻碍怪物: false,
            数据: {
              倒计时: 配置.耐久 || 15,
              爆炸时间: 配置.耐久 || 15,
              光照范围: 6 + (配置.强化 ? 2 : 0),
            },
            ...配置,
          });
        }
        更新倒计时() {
          return updateFlareLightSourceForRuntime($game, this);
        }
        移除自身() {
          return removeFlareLightSourceForRuntime($game, this);
        }
      },
    );
  });
}
