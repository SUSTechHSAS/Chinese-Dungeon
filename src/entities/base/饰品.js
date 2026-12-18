/**
 * entities/base/饰品
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/base/饰品';

export function install($game) {
  // Original statement 477, HTML line 32998
  $game.addInitializer(477, function () {
    $game.initialize(
      '饰品',
      class 饰品 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '饰品',
            最大堆叠数量: 1,
            图标: entityContent($game).state.render.图标映射.饰品,
            ...配置,
          });
        }
        使用() {
          return false;
        }
      },
    );
  });
}
