import {
  clickLocalEditorCell,
  handleLocalEditorCanvasInput,
  saveLocalEditorHistoryAsync,
} from '../../application/editor-input.js';

export const id = 'features/editor/input';

export function install($game) {
  // Original statement 961, HTML line 58403
  $game.addInitializer(961, function () {
    $game.initialize('editorSaveTimeout', null);
  });

  // Original statement 962, HTML line 58404
  $game.addInitializer(962, function () {
    $game.initialize('EDITOR_SAVE_DEBOUNCE_DELAY', 500);
  });

  // Original statement 963, HTML line 58406
  $game.defineFunction('异步保存编辑器状态', function 异步保存编辑器状态() {
    return saveLocalEditorHistoryAsync($game);
  });

  // Original statement 964, HTML line 58411
  $game.defineFunction(
    '编辑器画布事件处理',
    function 编辑器画布事件处理(clientX, clientY, eventType, originalEvent) {
      return handleLocalEditorCanvasInput($game, clientX, clientY, eventType, originalEvent);
    },
  );

  // Original statement 965, HTML line 58770
  $game.defineFunction('编辑器单击处理', function 编辑器单击处理(横坐标, 纵坐标) {
    return clickLocalEditorCell($game, 横坐标, 纵坐标);
  });
}
