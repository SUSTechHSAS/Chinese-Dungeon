import { openLocalPropertyEditor } from '../../application/property-editor.js';

/** Legacy registration only; selection, presentation and model changes have separate boundaries. */
export const id = 'features/editor/property-editor';

export function install($game) {
  // Original statement 970, HTML line 59297
  $game.defineFunction('打开属性编辑器', function 打开属性编辑器(对象, 横坐标, 纵坐标) {
    return openLocalPropertyEditor($game, 对象, 横坐标, 纵坐标, this);
  });
}
