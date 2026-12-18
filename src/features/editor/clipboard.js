import { copyLocalEditorRegion, pasteLocalEditorRegion } from '../../application/editor-regions.js';

/** Legacy names are retained only at the local editor boundary. */
export const id = 'features/editor/clipboard';

export function install($game) {
  // Original statement 959, HTML line 58304
  $game.defineFunction('编辑器复制选区', function 编辑器复制选区(x1, y1, x2, y2) {
    return copyLocalEditorRegion($game, x1, y1, x2, y2);
  });

  // Original statement 960, HTML line 58345
  $game.defineFunction('编辑器粘贴选区', function 编辑器粘贴选区(x, y) {
    return pasteLocalEditorRegion($game, x, y);
  });
}
