import { hideLoadingWithRuntime, showLoadingWithRuntime } from '../application/loading.js';

/** ui/loading: compatibility registrations for the loading overlay. */
export const id = 'ui/loading';

export function install($game) {
  // Original statement 601; source retained in content-manifest.json
  $game.defineFunction('显示等待界面', function 显示等待界面(提示信息) {
    return showLoadingWithRuntime($game, 提示信息);
  });

  // Original statement 602; source retained in content-manifest.json
  $game.defineFunction('隐藏等待界面', function 隐藏等待界面() {
    return hideLoadingWithRuntime($game);
  });
}
