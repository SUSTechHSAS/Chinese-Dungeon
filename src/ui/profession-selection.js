import { showProfessionSelectionWithRuntime } from '../application/game-setup-selection.js';

export const id = 'ui/profession-selection';

export function install($game) {
  // Original statement 1026, HTML line 66608
  $game.defineFunction('显示职业选择界面', function 显示职业选择界面() {
    return showProfessionSelectionWithRuntime($game);
  });
}
