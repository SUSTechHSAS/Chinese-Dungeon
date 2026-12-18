/**
 * entities/items/objects/存档点
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/objects/存档点';

import {
  markLocalCheckpointInteractionTarget,
  tryInteractCheckpointForRuntime,
} from '../../../application/item-checkpoint.js';
import { formatCheckpointTooltip } from '../../../ui/items/checkpoint-tooltip.js';

export function install($game) {
  // Original statement 449, HTML line 30693
  $game.addInitializer(449, function () {
    $game.initialize(
      '存档点',
      class 存档点 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '存档点',
            图标: entityContent($game).state.render.图标映射.存档点,
            品质: 5,
            颜色索引: 1,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: true,
            效果描述: '互动后，你的重生点将被设置在此处。',
            数据: {
              目标X: 配置.数据?.目标X ?? null,
              目标Y: 配置.数据?.目标Y ?? null,
            },
            ...配置,
          });
          markLocalCheckpointInteractionTarget(this, 存档点.prototype);
        }

        尝试互动(actor = null) {
          return tryInteractCheckpointForRuntime($game, this, actor);
        }

        获取提示() {
          return formatCheckpointTooltip(this, () => super.获取提示());
        }
      },
    );
  });
}
