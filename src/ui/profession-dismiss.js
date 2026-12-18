import { hideProfessionSelectionWithRuntime } from '../application/game-setup-selection.js';

export const id = 'ui/profession-dismiss';

export function install($game) {
  // Original statement 1029, HTML line 66879
  $game.defineFunction('隐藏职业选择界面', function 隐藏职业选择界面(回调函数) {
    return hideProfessionSelectionWithRuntime($game, 回调函数);
  });
}
