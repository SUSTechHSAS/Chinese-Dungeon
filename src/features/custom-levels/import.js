/**
 * features/custom-levels/import
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import {
  importCustomLevelWithRuntime,
  resetCustomLevelWithRuntime,
} from '../../application/custom-level-loading.js';
import { getGameModeView } from '../../application/game-mode-views.js';

export const id = 'features/custom-levels/import';

export function install($game) {
  // Original statement 875, HTML line 55548
  $game.addInitializer(875, function () {
    $game.initialize('游戏模式选择菜单', getGameModeView($game, '游戏模式选择菜单'));
  });

  // Original statement 876, HTML line 55549
  $game.addInitializer(876, function () {
    $game.initialize('返回主菜单按钮', getGameModeView($game, '返回主菜单按钮'));
  });

  // Original statement 877, HTML line 55550
  $game.addInitializer(877, function () {
    $game.initialize('无尽地牢按钮', getGameModeView($game, '无尽地牢按钮'));
  });

  // Original statement 878, HTML line 55551
  $game.addInitializer(878, function () {
    $game.initialize('创意关卡按钮', getGameModeView($game, '创意关卡按钮'));
  });

  // Original statement 879, HTML line 55552
  $game.addInitializer(879, function () {
    $game.initialize('创意关卡文件输入', getGameModeView($game, '创意关卡文件输入'));
  });

  // Original statement 880, HTML line 55556
  $game.defineFunction('导入创意关卡', async function 导入创意关卡(存档字符串) {
    return importCustomLevelWithRuntime($game, 存档字符串);
  });

  // Original statement 881, HTML line 55600
  $game.defineFunction('重置创意关卡', function 重置创意关卡() {
    return resetCustomLevelWithRuntime($game);
  });

  // Original statement 882, HTML line 55618
  $game.defineFunction('发布关卡', async function 发布关卡() {
    return publishEditorLevelWithRuntime($game);
  });
}
import { publishEditorLevelWithRuntime } from '../../application/custom-level-publishing.js';
