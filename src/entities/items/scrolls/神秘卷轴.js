import { entityContent } from '../../../application/entity-content-context.js';
import { runScrollOperation } from '../../../application/item-scrolls.js';
import { usePassiveScroll } from '../../../features/items/scroll-lifecycle.js';
/**
 * entities/items/scrolls/神秘卷轴
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/scrolls/神秘卷轴';

export function install($game) {
  // Original statement 398, HTML line 26834
  $game.addInitializer(398, function () {
    $game.initialize(
      '神秘卷轴',
      class 神秘卷轴 extends entityContent($game).types.卷轴类 {
        constructor(配置) {
          super({
            名称: '神秘卷轴',
            品质: 3,
            效果描述: '浪费能量的空白卷轴',
            能量消耗: 15,
            强化: 配置.强化 || false,
            已解锁: 配置.已解锁 || false,
          });
        }
        //使用时不卸下即视为每回合消耗能量，消耗能量在卷轴基类处理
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
