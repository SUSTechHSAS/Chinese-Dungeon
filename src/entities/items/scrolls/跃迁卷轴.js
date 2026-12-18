import { entityContent } from '../../../application/entity-content-context.js';
import { runScrollOperation } from '../../../application/item-scrolls.js';
import { useTeleportScroll } from '../../../features/items/scroll-teleport.js';
/**
 * entities/items/scrolls/跃迁卷轴
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/scrolls/跃迁卷轴';

export function install($game) {
  // Original statement 407, HTML line 27775
  $game.addInitializer(407, function () {
    $game.initialize(
      '跃迁卷轴',
      class 跃迁卷轴 extends entityContent($game).types.卷轴类 {
        constructor(配置) {
          super({
            名称: '跃迁卷轴',
            品质: 3,
            效果描述: '随机传送到未探索区域，并解锁目标房间所有门',
            强化: 配置.强化 || false,
            能量消耗: 70,
            已解锁: 配置.已解锁 || false,
          });
        }

        使用() {
          return runScrollOperation(this, $game, 'use', ({ actor, ports }) =>
            useTeleportScroll(actor, this, ports),
          );
        }
      },
    );
  });
}
