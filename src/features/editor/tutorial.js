/**
 * features/editor/tutorial
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import {
  closeLocalEditorTutorial,
  runLocalEditorTutorial,
  updateLocalEditorTutorial,
} from '../../application/editor-tutorial.js';

export const id = 'features/editor/tutorial';

export function install($game) {
  // Original statement 622, HTML line 42063
  $game.defineFunction('显示编辑器教程', function 显示编辑器教程() {
    return runLocalEditorTutorial($game);
  });

  // Original statement 623, HTML line 42092
  $game.defineFunction('关闭编辑器教程', function 关闭编辑器教程() {
    return closeLocalEditorTutorial($game);
  });

  // Original statement 624, HTML line 42097
  $game.defineFunction('更新编辑器教程内容', function 更新编辑器教程内容() {
    return updateLocalEditorTutorial($game);
  });
}
