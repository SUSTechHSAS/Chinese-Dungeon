import { getSokobanType } from '../../../application/sokoban-types.js';

/** world/puzzles/sokoban/关卡生成: registrations grouped by their actual responsibility. */
export const id = 'world/puzzles/sokoban/关卡生成';

export function install($game) {
  // Original statement 592, HTML line 39977
  $game.addInitializer(592, function () {
    $game.initialize('关卡生成', getSokobanType($game, '关卡生成'));
  });
}
