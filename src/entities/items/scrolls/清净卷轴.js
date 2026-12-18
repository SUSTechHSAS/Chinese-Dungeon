import { entityContent } from '../../../application/entity-content-context.js';
import { runScrollOperation } from '../../../application/item-scrolls.js';
import { useCleansingScroll } from '../../../features/items/scroll-actions.js';
/**
 * entities/items/scrolls/清净卷轴
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/scrolls/清净卷轴';

export function install($game) {
  // Original statement 400, HTML line 26909
  $game.addInitializer(400, function () {
    $game.initialize(
      '清净卷轴',
      class 清净卷轴 extends entityContent($game).types.卷轴类 {
        constructor(配置) {
          super({
            名称: '清净卷轴',
            品质: 3,
            效果描述: '消耗大量能量，激活后去除自身所有效果',
            能量消耗: 10,
            强化: 配置.强化 || false,
            已解锁: 配置.已解锁 || false,
          });
        }

        使用() {
          return runScrollOperation(this, $game, 'use', ({ actor, ports }) =>
            useCleansingScroll(actor, this, ports),
          );
        }
      },
    );
  });
}
