import { entityContent } from '../../../application/entity-content-context.js';
import { resolveScrollContext, runScrollOperation } from '../../../application/item-scrolls.js';
import {
  countActiveScrolls,
  useBonusScroll,
  unloadBonusScroll,
} from '../../../features/items/scroll-bonuses.js';
/**
 * entities/items/scrolls/迅捷卷轴
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/scrolls/迅捷卷轴';

export function install($game) {
  // Original statement 397, HTML line 26781
  $game.addInitializer(397, function () {
    $game.initialize(
      '迅捷卷轴',
      class 迅捷卷轴 extends entityContent($game).types.卷轴类 {
        constructor(配置) {
          super({
            名称: '迅捷卷轴',
            品质: 3,
            效果描述: '激活后增加移动步数，效果可叠加，消耗能量',
            能量消耗: 配置.能量消耗 ?? 4,
            强化: 配置.强化 || false,
            已解锁: 配置.已解锁 || false,
          });
          this.速度加成值 = 2;
        }

        计算总迅捷加成() {
          const { actor, ports } = resolveScrollContext(this, $game);
          return countActiveScrolls(actor, 迅捷卷轴, '迅捷卷轴', ports, () => this.速度加成值);
        }

        使用() {
          return runScrollOperation(this, $game, 'use', ({ actor, ports }) =>
            useBonusScroll(actor, this, '移动步数', () => this.计算总迅捷加成, ports),
          );
        }

        卸下() {
          return runScrollOperation(this, $game, 'unload', ({ actor, ports }) =>
            unloadBonusScroll(actor, this, '移动步数', () => this.计算总迅捷加成, ports),
          );
        }
      },
    );
  });
}
