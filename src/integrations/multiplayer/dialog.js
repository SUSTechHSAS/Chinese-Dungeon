import {
  buildNetworkDialogForRuntime,
  closeNetworkDialogForRuntime,
  executeMultiplayerConnectionForRuntime,
  openNetworkDialogForRuntime,
} from '../../application/network-dialog.js';

/**
 * integrations/multiplayer/dialog
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'integrations/multiplayer/dialog';

export function install($game) {
  // Original statement 1067, HTML line 68098
  $game.defineFunction('构建联机设置窗口', function 构建联机设置窗口() {
    return buildNetworkDialogForRuntime($game);
  });

  // Original statement 1068, HTML line 68140
  $game.defineFunction('打开联机设置窗口', function 打开联机设置窗口() {
    return openNetworkDialogForRuntime($game);
  });

  // Original statement 1069, HTML line 68152
  $game.defineFunction('关闭联机设置窗口', function 关闭联机设置窗口() {
    return closeNetworkDialogForRuntime($game);
  });

  // Original statement 1070, HTML line 68165
  $game.defineFunction('执行联机连接', function 执行联机连接() {
    return executeMultiplayerConnectionForRuntime($game);
  });
}
