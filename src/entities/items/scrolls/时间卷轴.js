import { entityContent } from '../../../application/entity-content-context.js';
import { runScrollOperation } from '../../../application/item-scrolls.js';
import { usePassiveScroll } from '../../../features/items/scroll-lifecycle.js';
/**
 * entities/items/scrolls/时间卷轴
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/scrolls/时间卷轴';

export function install($game) {
  // Original statement 467, HTML line 32273
  $game.addInitializer(467, function () {
    $game.initialize(
      '时间卷轴',
      class 时间卷轴 extends entityContent($game).types.卷轴类 {
        constructor(配置) {
          super({
            名称: '时间卷轴',
            图标: entityContent($game).state.render.图标映射.时间卷轴,
            品质: 4,
            效果描述: '激活后，装备冷却和宠物恢复速度加快。持续消耗能量。',
            能量消耗: 4,
            强化: 配置.强化 || false,
            已解锁: 配置.已解锁 || false,
          });
        }
        使用() {
          return runScrollOperation(this, $game, 'use', ({ actor, ports }) =>
            usePassiveScroll(actor, this, ports),
          );
        }
        卸下() {
          return runScrollOperation(this, $game, 'unload', () => true);
        }
      },
    );
  });
}
