/**
 * entities/puzzles/chess/中国象棋炮
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import { cannonAttacks } from './attack-geometry.js';

export const id = 'entities/puzzles/chess/中国象棋炮';

export function install($game) {
  // Original statement 337, HTML line 20993
  $game.addInitializer(337, function () {
    $game.initialize(
      '中国象棋炮',
      class 中国象棋炮 extends entityContent($game).types.棋子 {
        constructor(配置 = {}) {
          super({
            名称: '中国象棋炮',
            图标: '♚',
            ...配置,
          });
        }

        // 只返回可吃子的格子（隔一个棋子后遇到的首个非空格）
        可攻击位置(x, y, 棋盘) {
          return cannonAttacks(x, y, 棋盘);
        }
      },
    );
  });
}
