import { playFromCurrentEditorPosition } from '../../application/editor-playtest.js';
import { handleEditorContextMenuWithRuntime } from '../../application/editor-context-menu.js';

/**
 * features/editor/playtest
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/editor/playtest';

export function install($game) {
  // Original statement 954, HTML line 58160
  $game.defineFunction('编辑器右键处理', function 编辑器右键处理(e) {
    return handleEditorContextMenuWithRuntime($game, e);
  });

  // Original statement 955, HTML line 58171
  $game.defineFunction('从当前位置开始游玩', function 从当前位置开始游玩() {
    return playFromCurrentEditorPosition($game);
  });
}
