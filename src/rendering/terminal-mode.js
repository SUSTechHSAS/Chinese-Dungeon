import {
  applyTerminalStyleWithRuntime,
  getWallCharacterWithRuntime,
  updateTerminalElementsWithRuntime,
} from '../application/terminal-presentation.js';

/**
 * rendering/terminal-mode
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'rendering/terminal-mode';

export function install($game) {
  // Original statement 753, HTML line 50007
  $game.defineFunction('应用命令行风格', function 应用命令行风格() {
    return applyTerminalStyleWithRuntime($game);
  });

  // Original statement 754, HTML line 50017
  $game.defineFunction('更新界面元素以适应风格', function 更新界面元素以适应风格() {
    return updateTerminalElementsWithRuntime($game);
  });

  // Original statement 755, HTML line 50053
  $game.defineFunction('获取墙壁字符', function 获取墙壁字符(单元格, 地牢数组) {
    return getWallCharacterWithRuntime($game, 单元格, 地牢数组);
  });
}
