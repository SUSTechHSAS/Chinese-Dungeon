/** entities/mechanisms/发生器: registrations grouped by their actual responsibility. */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/mechanisms/发生器';

export function install($game) {
  // Original statement 528, HTML line 37509
  $game.addInitializer(528, function () {
    $game.initialize(
      '发生器',
      class 发生器 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '发生器',
            图标: entityContent($game).state.render.图标映射.发生器,
            品质: 5,
            颜色索引: 4,
            能否拾起: false,
            是否正常物品: false,
            是否为隐藏物品: true,
            阻碍怪物: false,
            效果描述: '接收开关脉冲信号，执行预设脚本。',
            数据: {
              激发开关: '红',
              JS代码: "显示通知('发生器已触发！', '成功');",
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
