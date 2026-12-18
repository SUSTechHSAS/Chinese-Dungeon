/**
 * entities/items/objects/箭头
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import { getArrowIconWithRuntime } from '../../../application/arrow-icon.js';

export const id = 'entities/items/objects/箭头';

export function install($game) {
  // Original statement 529, HTML line 37533
  $game.addInitializer(529, function () {
    $game.initialize(
      '箭头',
      class 箭头 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '箭头',
            图标: entityContent($game).state.render.图标映射.箭头N,
            品质: 1,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: false,
            效果描述: '一个用于在地图上进行标记的箭头。',
            数据: {
              方向: 'N',
              ...配置.数据,
            },
            ...配置,
          });
        }
        get 图标() {
          return getArrowIconWithRuntime($game, this);
        }
        set 图标(a) {}
      },
    );
  });
}
