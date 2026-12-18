import { entityContent } from '../../../application/entity-content-context.js';
import {
  resolveTranslocationContext,
  useTranslocationForRuntime,
} from '../../../application/item-translocation.js';
import { useTranslocationScroll } from '../../../features/items/translocation.js';
/**
 * entities/items/scrolls/易位卷轴
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/scrolls/易位卷轴';

export function install($game) {
  // Original statement 403, HTML line 27362
  $game.addInitializer(403, function () {
    $game.initialize(
      '易位卷轴',
      class 易位卷轴 extends entityContent($game).types.卷轴类 {
        constructor(配置) {
          super({
            名称: '易位卷轴',
            品质: 4,
            效果描述: '启用后，在画面中点选一个单位，与它互换位置。',
            能量消耗: 55,
            ...配置,
          });
        }

        使用() {
          return useTranslocationForRuntime(this, $game, () =>
            useTranslocationScroll(resolveTranslocationContext(this, $game)),
          );
        }
      },
    );
  });
}
