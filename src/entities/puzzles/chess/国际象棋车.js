/**
 * entities/puzzles/chess/国际象棋车
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import { rookAttacks } from './attack-geometry.js';

export const id = 'entities/puzzles/chess/国际象棋车';

export function install($game) {
  // Original statement 334, HTML line 20908
  $game.addInitializer(334, function () {
    $game.initialize(
      '国际象棋车',
      class 国际象棋车 extends entityContent($game).types.棋子 {
        constructor(配置 = {}) {
          super({
            名称: '国际象棋车',
            图标: '♜',
            ...配置,
          });
        }
        可攻击位置(x, y, 棋盘) {
          return rookAttacks(x, y, 棋盘);
        }
      },
    );
  });
}
