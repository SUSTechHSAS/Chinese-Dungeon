import { entityContent } from '../../../application/entity-content-context.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import {
  markLocalObsidianInteractionTarget,
  removeObsidianForRuntime,
  tryInteractObsidianForRuntime,
  updateObsidianForRuntime,
  useObsidianBlockForRuntime,
} from '../../../application/obsidian.js';

/**
 * entities/items/objects/黑曜石
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/黑曜石';

export function install($game) {
  // Original statement 429, HTML line 29542
  $game.addInitializer(429, function () {
    $game.initialize(
      '黑曜石',
      class 黑曜石 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '黑曜石',
            图标: entityContent($game).state.render.图标映射.黑曜石,
            品质: 2,
            颜色索引: 5,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: true,
            效果描述: '坚固的黑曜石，可以被破坏和收集。',
            数据: {
              互动次数: 0,
              怪物接触回合: 0,
              ...配置.数据,
            },
            ...配置,
          });
          markLocalObsidianInteractionTarget(this, 黑曜石.prototype);
          registerLocalPlayerItemUse($game, this, 黑曜石.prototype.使用, 'actor-first');

          if (this.能否拾起) {
            this.类型 = '工具';
            this.是否正常物品 = true;
            this.效果描述 = '可以放置的黑曜石块，能阻挡大部分生物。';
            this.名称 = '黑曜石块';
          } else {
            if (!entityContent($game).state.world.所有计时器.some((t) => t.唯一标识 === this.唯一标识)) {
              if (entityContent($game).state.game.游戏状态 === '地图编辑器') {
                if (配置?.玩家放置) this.玩家放置 = 配置?.玩家放置;
                return;
              }
              entityContent($game).state.world.所有计时器.push(this);
            }
          }
        }

        使用(actor = null) {
          return useObsidianBlockForRuntime($game, this, actor);
        }

        尝试互动(actor = null) {
          return tryInteractObsidianForRuntime($game, this, actor);
        }

        更新倒计时() {
          return updateObsidianForRuntime($game, this);
        }

        移除自身() {
          return removeObsidianForRuntime($game, this);
        }
      },
    );
  });
}
