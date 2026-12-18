import { getSokobanType } from '../../../application/sokoban-types.js';

/** world/puzzles/sokoban/关卡质量评估器: registrations grouped by their actual responsibility. */
export const id = 'world/puzzles/sokoban/关卡质量评估器';

export function install($game) {
  // Original statement 593, HTML line 40035
  $game.addInitializer(593, function () {
    $game.initialize('关卡质量评估器', getSokobanType($game, '关卡质量评估器'));
  });
}
