/**
 * entities/puzzles/chess/国际象棋象
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import { bishopAttacks } from './attack-geometry.js';

export const id = 'entities/puzzles/chess/国际象棋象';

export function install($game) {
  // Original statement 336, HTML line 20958
  $game.addInitializer(336, function () {
    $game.initialize(
      '国际象棋象',
      class 国际象棋象 extends entityContent($game).types.棋子 {
        constructor(配置 = {}) {
          super({
            名称: '国际象棋象',
            图标: '♝',
            ...配置,
          });
        }

        可攻击位置(x, y, 棋盘) {
          return bishopAttacks(x, y, 棋盘);
        }
      },
    );
  });
}
