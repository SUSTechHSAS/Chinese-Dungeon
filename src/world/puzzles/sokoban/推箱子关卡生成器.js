import { getSokobanType } from '../../../application/sokoban-types.js';

/** world/puzzles/sokoban/推箱子关卡生成器: registrations grouped by their actual responsibility. */
export const id = 'world/puzzles/sokoban/推箱子关卡生成器';

export function install($game) {
  // Original statement 594, HTML line 40055
  $game.addInitializer(594, function () {
    $game.initialize('推箱子关卡生成器', getSokobanType($game, '推箱子关卡生成器'));
  });
}
