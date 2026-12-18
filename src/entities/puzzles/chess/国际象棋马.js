/**
 * entities/puzzles/chess/国际象棋马
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import { knightAttacks } from './attack-geometry.js';

export const id = 'entities/puzzles/chess/国际象棋马';

export function install($game) {
  // Original statement 335, HTML line 20931
  $game.addInitializer(335, function () {
    $game.initialize(
      '国际象棋马',
      class 国际象棋马 extends entityContent($game).types.棋子 {
        constructor(配置 = {}) {
          super({
            名称: '国际象棋马',
            图标: '♞',
            ...配置,
          });
        }

        可攻击位置(x, y, 棋盘) {
          return knightAttacks(x, y, 棋盘);
        }
      },
    );
  });
}
