import {
  applyGameSettingsWithRuntime,
  closeGameSettingsWindowWithRuntime,
  loadGameSettingsWithRuntime,
  openGameSettingsWindowWithRuntime,
  refreshInventoryItemIconsWithRuntime,
  saveGameSettingsWithRuntime,
} from '../../application/settings-preferences.js';

/**
 * ui/settings/preferences
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'ui/settings/preferences';

export function install($game) {
  // Original statement 1013, HTML line 66046
  $game.defineFunction('加载设置', function 加载设置() {
    loadGameSettingsWithRuntime($game);
  });

  // Original statement 1014, HTML line 66070
  $game.defineFunction('打开设置窗口', function 打开设置窗口() {
    return openGameSettingsWindowWithRuntime($game);
  });

  // Original statement 1015, HTML line 66225
  $game.defineFunction('保存并应用设置', async function 保存并应用设置() {
    await saveGameSettingsWithRuntime($game);
  });

  // Original statement 1016, HTML line 66275
  $game.defineFunction('刷新UI中所有物品图标', function 刷新UI中所有物品图标() {
    return refreshInventoryItemIconsWithRuntime($game);
  });

  // Original statement 1017, HTML line 66299
  $game.defineFunction('应用所有设置', function 应用所有设置(actor) {
    return applyGameSettingsWithRuntime($game, actor);
  });

  // Original statement 1018, HTML line 66382
  $game.defineFunction('关闭设置窗口', function 关闭设置窗口(actor) {
    return closeGameSettingsWindowWithRuntime($game, actor);
  });
}
