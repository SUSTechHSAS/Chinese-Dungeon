import {
  exportLocalEditorMap,
  importLocalEditorMap,
  downloadLocalEditorMap,
} from '../../application/editor-map-io.js';

import { playFromEditorSpawn } from '../../application/editor-playtest.js';
import { closePropertyEditorWithRuntime } from '../../application/editor-close-property.js';

/**
 * features/editor/map-actions
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/editor/map-actions';

export function install($game) {
  // Original statement 972, HTML line 61518

  // Original statement 973, HTML line 61564
  $game.defineFunction('关闭属性编辑器', function 关闭属性编辑器() {
    return closePropertyEditorWithRuntime($game);
  });

  // Original statement 974, HTML line 61572
  $game.defineFunction('下载地图文件', function 下载地图文件() {
    return downloadLocalEditorMap($game);
  });

  // Original statement 975, HTML line 61591
  $game.defineFunction('进入编辑器游玩模式', function 进入编辑器游玩模式() {
    return playFromEditorSpawn($game);
  });

  // Original statement 976, HTML line 61689
  $game.defineFunction('导出地图', function 导出地图() {
    return exportLocalEditorMap($game);
  });

  // Original statement 977, HTML line 61697
  $game.defineFunction('导入地图', function 导入地图(存档字符串) {
    return importLocalEditorMap($game, 存档字符串);
  });
}
