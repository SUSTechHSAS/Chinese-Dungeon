import { getSokobanType } from '../../../application/sokoban-types.js';

/** world/puzzles/sokoban/状态: registrations grouped by their actual responsibility. */
export const id = 'world/puzzles/sokoban/状态';

export function install($game) {
  // Original statement 590, HTML line 39762
  $game.addInitializer(590, function () {
    $game.initialize('状态', getSokobanType($game, '状态'));
  });
}
