import {
  getInventoryPanelActorForRuntime,
  initializeInventoryPanelEventsWithRuntime,
  openInGameSettingsForRuntime,
  toggleLogPanelForRuntime,
  toggleInventoryWithRuntime,
  toggleLocalInventoryWithRuntime,
} from '../../application/inventory-panel.js';
import { bindInventoryOutsideClickWithRuntime } from '../../application/inventory-outside-click.js';

/**
 * ui/inventory/panel
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'ui/inventory/panel';

export function install($game) {
  // Original statement 720, HTML line 48965
  $game.defineFunction('切换日志显示', function 切换日志显示(actor) {
    return toggleLogPanelForRuntime($game, actor);
  });

  // Original statement 721, HTML line 48980
  $game.defineFunction('打开游戏内设置', function 打开游戏内设置(actor) {
    return openInGameSettingsForRuntime($game, actor);
  });

  // Original statement 722, HTML line 48992
  $game.defineFunction('切换背包显示', function 切换背包显示(actor = undefined) {
    if (actor === undefined) return toggleLocalInventoryWithRuntime($game);
    return toggleInventoryWithRuntime($game, actor);
  });

  // Original statement 723, HTML line 49043
  $game.defineFunction('初始化背包事件监听', function 初始化背包事件监听() {
    return initializeInventoryPanelEventsWithRuntime($game);
  });

  // Original statement 724, HTML line 49219
  $game.addInitializer(724, function () {
    bindInventoryOutsideClickWithRuntime($game);
  });
}
