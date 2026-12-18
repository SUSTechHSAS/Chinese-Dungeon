/** entities/mechanisms/侦测器: registrations grouped by their actual responsibility. */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/mechanisms/侦测器';

export function install($game) {
  // Original statement 527, HTML line 37482
  $game.addInitializer(527, function () {
    $game.initialize(
      '侦测器',
      class 侦测器 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '侦测器',
            图标: entityContent($game).state.render.图标映射.侦测器,
            品质: 4,
            颜色索引: 3,
            能否拾起: false,
            是否正常物品: false,
            是否为隐藏物品: true,
            阻碍怪物: false,
            效果描述: '侦测特定事件并触发开关。',
            数据: {
              侦测范围: 5,
              侦测事件: '玩家移动',
              切换开关: '红蓝',
              ...配置.数据,
            },
            ...配置,
          });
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
