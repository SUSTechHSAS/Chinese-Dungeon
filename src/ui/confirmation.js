import { showConfirmationDialogWithRuntime } from '../application/confirmation.js';

export const id = 'ui/confirmation';

export function install($game) {
  // Original statement 1010, HTML line 65857
  $game.defineFunction(
    '显示自定义确认对话框',
    function 显示自定义确认对话框(message, onConfirm, options = undefined) {
      return showConfirmationDialogWithRuntime($game, message, onConfirm, options);
    },
  );
}
