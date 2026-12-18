import { entityContent } from '../../../application/entity-content-context.js';
import { runScrollOperation } from '../../../application/item-scrolls.js';
import { useSolarScroll } from '../../../features/items/scroll-actions.js';
/**
 * entities/items/scrolls/太阳卷轴
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/scrolls/太阳卷轴';

export function install($game) {
  // Original statement 406, HTML line 27705
  $game.addInitializer(406, function () {
    $game.initialize(
      '太阳卷轴',
      class 太阳卷轴 extends entityContent($game).types.卷轴类 {
        constructor(配置 = {}) {
          super({
            名称: '太阳卷轴',

            品质: 4,
            效果描述: '召唤阳光打击房间内所有敌人并恢复生命。每个房间限用一次。',
            能量消耗: 60,
            强化: 配置.强化 || false,
            已解锁: 配置.已解锁 || false,
            ...配置,
          });
        }

        使用() {
          return runScrollOperation(this, $game, 'use', ({ actor, ports }) =>
            useSolarScroll(actor, this, ports),
          );
        }
      },
    );
  });
}
