import {
  collectLocalDefinitions,
  hideLocalMainMenu,
  hideLocalModeMenu,
  getMainMenuView,
  showLocalMainMenu,
  showLocalModeMenu,
} from '../application/main-menu.js';
import { bindEditorButtonWithRuntime } from '../application/main-menu-events.js';

/** Legacy main-menu bindings; menu rules are assembled by the application adapter. */
export const id = 'ui/main-menu';

export function install($game) {
  $game.addInitializer(849, function () {
    $game.initialize('主菜单容器', getMainMenuView($game, '主菜单容器'));
  });
  $game.addInitializer(850, function () {
    $game.initialize('新建游戏按钮', getMainMenuView($game, '新建游戏按钮'));
  });
  $game.addInitializer(851, function () {
    $game.initialize('读取存档按钮', getMainMenuView($game, '读取存档按钮'));
  });
  $game.addInitializer(852, function () {
    $game.initialize('图鉴按钮', getMainMenuView($game, '图鉴按钮'));
  });
  $game.addInitializer(853, function () {
    $game.initialize('读凭证按钮', getMainMenuView($game, '读凭证按钮'));
  });
  $game.addInitializer(854, function () {
    $game.initialize('地图编辑器按钮', getMainMenuView($game, '地图编辑器按钮'));
  });
  $game.addInitializer(855, function () {
    bindEditorButtonWithRuntime($game);
  });

  $game.defineFunction('收集所有定义', function 收集所有定义() {
    return collectLocalDefinitions($game);
  });
  $game.defineFunction('显示主菜单', function 显示主菜单() {
    return showLocalMainMenu($game);
  });
  $game.defineFunction('隐藏主菜单', function 隐藏主菜单() {
    return hideLocalMainMenu($game);
  });
  $game.defineFunction('显示游戏模式选择', function 显示游戏模式选择() {
    return showLocalModeMenu($game);
  });
  $game.defineFunction('隐藏游戏模式选择', function 隐藏游戏模式选择() {
    return hideLocalModeMenu($game);
  });
}
