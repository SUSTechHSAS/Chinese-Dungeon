import { getSokobanType } from '../../../application/sokoban-types.js';

/** world/puzzles/sokoban/状态节点: registrations grouped by their actual responsibility. */
export const id = 'world/puzzles/sokoban/状态节点';

export function install($game) {
  // Original statement 589, HTML line 39735
  $game.addInitializer(589, function () {
    $game.initialize('状态节点', getSokobanType($game, '状态节点'));
  });
}
