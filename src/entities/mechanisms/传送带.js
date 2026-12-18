import { entityContent } from '../../application/entity-content-context.js';
import { getConveyorDefaultsForRuntime, registerConveyorForRuntime } from '../../application/conveyors.js';

/** entities/mechanisms/传送带: registrations grouped by their actual responsibility. */
export const id = 'entities/mechanisms/传送带';

export function install($game) {
  // Original statement 363, HTML line 23112
  $game.addInitializer(363, function () {
    $game.initialize(
      '传送带',
      class 传送带 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '传送带',
            图标: '→',
            品质: 2,
            能否拾起: false,
            阻碍怪物: false,
            是否正常物品: false,
            效果描述: '将物品或生物向指定方向传送。',
            ...配置,
            数据: {
              ...getConveyorDefaultsForRuntime($game, 配置),
              ...配置.数据,
            },
          });
          registerConveyorForRuntime($game, this);
        }
        set 颜色索引(a) {}
        get 颜色索引() {
          return this.自定义数据.get('开关控制') ? 4 : this.自定义数据.get('开关激发') ? 3 : 2;
        }

        get 图标() {
          const 方向图标 = { N: '↑', S: '↓', E: '→', W: '←' };
          return 方向图标[this.自定义数据.get('方向')] || '→';
        }
        set 图标(a) {}
      },
    );
  });
}
