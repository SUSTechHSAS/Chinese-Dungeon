import { entityContent } from '../../../application/entity-content-context.js';
import { getTextDisplayTooltip } from '../../../ui/items/text-display-tooltip.js';

/**
 * entities/items/objects/文本展示框
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/文本展示框';

export function install($game) {
  // Original statement 522, HTML line 37273
  $game.addInitializer(522, function () {
    $game.initialize(
      '文本展示框',
      class 文本展示框 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '文本展示框',
            图标: 'T',
            品质: 1,
            颜色索引: 5,
            能否拾起: false,
            是否正常物品: false,
            是否为隐藏物品: true,
            阻碍怪物: false,
            效果描述: '在地图上显示一行文字，用于注释或标题。',
            数据: {
              内容: 配置.数据?.内容 || '示例文本',
              字体大小: 配置.数据?.字体大小 || 16,
              颜色: 配置.数据?.颜色 || '#FFFFFF',
            },
            ...配置,
          });
        }

        尝试互动() {
          return false;
        }

        获取提示() {
          return getTextDisplayTooltip(this);
        }
      },
    );
  });
}
