/**
 * ui/settings/in-game
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import {
  closeInGameSettingsForRuntime,
  copyInGameTerminalScreenForRuntime,
  getInGameCellCharacterForRuntime,
  toggleInGameSettingsForRuntime,
} from '../../application/in-game-settings.js';

export const id = 'ui/settings/in-game';

export function install($game) {
  // Original statement 815, HTML line 52708
  $game.defineFunction('切换设置菜单', function 切换设置菜单(actor) {
    return toggleInGameSettingsForRuntime($game, actor);
  });

  // Original statement 816, HTML line 52748
  $game.defineFunction('获取单元格字符', function 获取单元格字符(x, y, actor) {
    return getInGameCellCharacterForRuntime($game, x, y, actor);
  });

  // Original statement 817, HTML line 52773
  $game.defineFunction('复制命令行画面', function 复制命令行画面(actor) {
    return copyInGameTerminalScreenForRuntime($game, actor);
  });

  // Original statement 818, HTML line 52798
  $game.defineFunction('关闭设置菜单', function 关闭设置菜单(actor) {
    return closeInGameSettingsForRuntime($game, actor);
  });
}
