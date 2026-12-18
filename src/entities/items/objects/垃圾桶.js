import { entityContent } from '../../../application/entity-content-context.js';
import { updateTrashCanForRuntime } from '../../../application/item-trash-can.js';

/**
 * entities/items/objects/垃圾桶
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/垃圾桶';

export function install($game) {
  // Original statement 523, HTML line 37304
  $game.addInitializer(523, function () {
    $game.initialize(
      '垃圾桶',
      class 垃圾桶 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '垃圾桶',
            图标: entityContent($game).state.render.图标映射.垃圾桶,
            品质: 3,
            颜色索引: 5,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: false, // 怪物不会主动避开它
            效果描述: '危险！任何进入的生物或物品都会被销毁。',
            数据: {
              倒计时: -1,
              爆炸时间: -1,
              ...配置.数据,
            },
            ...配置,
          });

          if (!entityContent($game).state.world.所有计时器.some((t) => t.唯一标识 === this.唯一标识)) {
            if (entityContent($game).state.game.游戏状态 === '地图编辑器') {
              if (配置?.玩家放置) this.玩家放置 = 配置?.玩家放置;
              return;
            }
            entityContent($game).state.world.所有计时器.push(this);
          }
        }

        更新倒计时(actor) {
          return updateTrashCanForRuntime($game, this, actor);
        }

        尝试互动() {
          return false;
        }
        使用() {
          return false;
        }
      },
    );
  });
}
