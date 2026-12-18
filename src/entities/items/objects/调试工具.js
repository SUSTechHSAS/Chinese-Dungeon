import { entityContent } from '../../../application/entity-content-context.js';
import { openLocalDebugTool, executeLocalDebugCommand } from '../../../application/debug-tool.js';
import { formatDebugToolTooltip } from '../../../ui/items/debug-tool-tooltip.js';

/**
 * entities/items/objects/调试工具
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/调试工具';

export function install($game) {
  // Original statement 413, HTML line 28119
  $game.addInitializer(413, function () {
    $game.initialize(
      '调试工具',
      class 调试工具 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '工具',
            名称: '调试工具',
            图标: entityContent($game).state.render.图标映射.调试工具,
            品质: 5,
            颜色索引: 4,
            最大堆叠数量: 1,
            效果描述: '打开调试命令输入界面。',
            数据: {},
            ...配置,
          });
        }

        使用() {
          this.打开调试输入界面();
          return true;
        }

        打开调试输入界面() {
          return openLocalDebugTool($game, this);
        }

        解析并执行命令(命令文本) {
          return executeLocalDebugCommand($game, 命令文本);
        }

        获取提示() {
          return formatDebugToolTooltip(this);
        }
      },
    );
  });
}
