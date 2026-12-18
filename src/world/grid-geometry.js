/** world/grid-geometry: registrations grouped by their actual responsibility. */
import {
  getLineCells,
  getMoveDirection as getCardinalMoveDirection,
} from '../features/world/grid-geometry.js';

export const id = 'world/grid-geometry';

export function install($game) {
  // Original statement 997; source retained in content-manifest.json
  $game.defineFunction('获取直线格子', function 获取直线格子(x0, y0, x1, y1) {
    return getLineCells(x0, y0, x1, y1);
  });

  // Original statement 644; source retained in content-manifest.json
  $game.defineFunction('getMoveDirection', function getMoveDirection(fromX, fromY, toX, toY) {
    return getCardinalMoveDirection(fromX, fromY, toX, toY);
  });
}
