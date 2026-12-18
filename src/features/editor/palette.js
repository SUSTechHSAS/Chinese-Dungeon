import { fillLocalEditorPalette } from '../../application/editor-palette.js';

export const id = 'features/editor/palette';

export function install($game) {
  // Original statement 935, HTML line 57166
  $game.defineFunction('填充编辑器背包', function 填充编辑器背包() {
    return fillLocalEditorPalette($game);
  });
}
