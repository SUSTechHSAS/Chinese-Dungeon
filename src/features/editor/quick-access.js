import {
  renderLocalEditorQuickAccess,
  selectLocalEditorPaletteEntry,
} from '../../application/editor-palette.js';

export const id = 'features/editor/quick-access';

export function install($game) {
  // Original statement 945, HTML line 57872
  $game.defineFunction('更新编辑器快速访问栏', function 更新编辑器快速访问栏() {
    return renderLocalEditorQuickAccess($game);
  });
  // Original statement 946, HTML line 57918
  $game.defineFunction('设置编辑器选中项', function 设置编辑器选中项(实例) {
    return selectLocalEditorPaletteEntry($game, 实例);
  });
}
