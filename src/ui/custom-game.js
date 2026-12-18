import { hideCustomGameWithRuntime, showCustomGameWithRuntime } from '../application/game-setup-selection.js';

export const id = 'ui/custom-game';

export function install($game) {
  // Original statement 1027, HTML line 66755
  $game.defineFunction('显示自定义游戏界面', function 显示自定义游戏界面() {
    return showCustomGameWithRuntime($game);
  });

  // Original statement 1028, HTML line 66872
  $game.defineFunction('隐藏自定义游戏界面', function 隐藏自定义游戏界面(回调函数) {
    return hideCustomGameWithRuntime($game, 回调函数);
  });
}
