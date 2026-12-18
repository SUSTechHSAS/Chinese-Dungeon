import {
  exportLocalSaveFile,
  importLocalSaveFile,
  initializeLocalSaveFilePicker,
} from '../application/save-files.js';

/**
 * persistence/files
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'persistence/files';

export function install($game) {
  // Original statement 988, HTML line 63835
  $game.defineFunction('导出存档', function 导出存档() {
    return exportLocalSaveFile($game);
  });

  // Original statement 989, HTML line 63879
  $game.defineFunction('导入存档', function 导入存档(存档字符串) {
    return importLocalSaveFile($game, 存档字符串);
  });

  // Original statement 990, HTML line 63913
  $game.addInitializer(990, function () {
    initializeLocalSaveFilePicker($game);
  });
}
