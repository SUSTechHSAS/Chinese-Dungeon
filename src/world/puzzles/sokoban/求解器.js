import { getSokobanType } from '../../../application/sokoban-types.js';

/** world/puzzles/sokoban/求解器: registrations grouped by their actual responsibility. */
export const id = 'world/puzzles/sokoban/求解器';

export function install($game) {
  // Original statement 591, HTML line 39900
  $game.addInitializer(591, function () {
    $game.initialize('求解器', getSokobanType($game, '求解器'));
  });
}
