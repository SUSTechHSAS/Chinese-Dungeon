/** Compatibility entry for the tutorial menu's UI and loading workflow. */
import {
  hideTutorialMenuForRuntime,
  loadTutorialForRuntime,
  showTutorialMenuForRuntime,
} from '../application/tutorial-menu.js';

export const id = 'ui/tutorial-menu';

export function install($game) {
  // Original statement 883, HTML line 55668
  $game.defineFunction('显示教程选择菜单', function 显示教程选择菜单() {
    showTutorialMenuForRuntime($game);
  });

  // Original statement 884, HTML line 55700
  $game.defineFunction('隐藏教程选择菜单', function 隐藏教程选择菜单(回调) {
    hideTutorialMenuForRuntime($game, 回调);
  });

  // Original statement 885, HTML line 55721
  $game.defineFunction('加载并开始教程', async function 加载并开始教程(文件名) {
    return loadTutorialForRuntime($game, 文件名);
  });
}
