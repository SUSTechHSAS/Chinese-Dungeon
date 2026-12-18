import { entityContent } from '../../../application/entity-content-context.js';
import { runScrollOperation } from '../../../application/item-scrolls.js';
import { useAnnihilationScroll } from '../../../features/items/scroll-actions.js';
/**
 * entities/items/scrolls/湮灭卷轴
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/scrolls/湮灭卷轴';

export function install($game) {
  // Original statement 442, HTML line 30486
  $game.addInitializer(442, function () {
    $game.initialize(
      '湮灭卷轴',
      class 湮灭卷轴 extends entityContent($game).types.卷轴类 {
        constructor(配置) {
          super({
            名称: '湮灭卷轴',
            品质: 3,
            效果描述: '销毁所有已装备物品',
            能量消耗: 0,
            强化: 配置.强化 || false,
            已解锁: 配置.已解锁 || false,
          });
        }

        使用() {
          return runScrollOperation(this, $game, 'use', ({ actor, ports }) =>
            useAnnihilationScroll(actor, this, ports),
          );
        }
      },
    );
  });
}
