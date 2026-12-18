import { generateSunkenMazeForRuntime } from '../../application/sunken-maze.js';

/**
 * world/levels/sunken-maze
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'world/levels/sunken-maze';

export function install($game) {
  // Original statement 1001, HTML line 64572
  $game.defineFunction('生成沉没的迷宫', function 生成沉没的迷宫() {
    return generateSunkenMazeForRuntime($game);
  });
}
