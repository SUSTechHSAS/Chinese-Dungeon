import {
  openLocalEditorFloorPicker,
  closeLocalEditorFloorPicker,
} from '../../application/editor-template.js';

import {
  openLocalGlobalSettings,
  closeLocalGlobalSettings,
  saveLocalGlobalSettings,
  toggleLocalEditorHud,
} from '../../application/editor-settings.js';

/**
 * features/editor/global-settings
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/editor/global-settings';

export function install($game) {
  // Original statement 867, HTML line 55226
  $game.defineFunction('打开全局设置窗口', function 打开全局设置窗口() {
    return openLocalGlobalSettings($game);
  });

  // Original statement 868, HTML line 55355
  $game.defineFunction('关闭全局设置窗口', function 关闭全局设置窗口() {
    return closeLocalGlobalSettings($game);
  });

  // Original statement 869, HTML line 55364
  $game.defineFunction('显示楼层选择窗口', function 显示楼层选择窗口(存档字符串) {
    return openLocalEditorFloorPicker($game, 存档字符串);
  });

  // Original statement 870, HTML line 55459
  $game.defineFunction('关闭楼层选择窗口', function 关闭楼层选择窗口() {
    return closeLocalEditorFloorPicker($game);
  });

  // Original statement 871, HTML line 55465
  $game.defineFunction('处理HUD切换按钮点击', function 处理HUD切换按钮点击() {
    return toggleLocalEditorHud($game);
  });

  // Original statement 872, HTML line 55473
  $game.defineFunction('保存全局设置', function 保存全局设置() {
    return saveLocalGlobalSettings($game);
  });
}
