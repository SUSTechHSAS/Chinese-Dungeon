/**
 * entities/items/objects/金币
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import { formatGoldName } from '../../../ui/items/gold-name.js';

export const id = 'entities/items/objects/金币';

export function install($game) {
  // Original statement 328, HTML line 20193
  $game.addInitializer(328, function () {
    $game.initialize(
      '金币',
      class 金币 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '金币',
            名称: '金币',
            图标: entityContent($game).state.render.图标映射.金币,
            品质: 1,
            颜色索引: 2,
            堆叠数量: 配置.数量 || 1,
            是否隐藏: 配置.是否隐藏 || false,
            材质: entityContent($game).data.材质.金质,
            ...配置,
          });
        }

        获取名称() {
          return formatGoldName(this);
        }
        使用() {
          return false;
        }
      },
    );
  });
}
