/**
 * application/startup
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import {
  bindSettingsCloseWithRuntime,
  bindSettingsOpenWithRuntime,
  bindSettingsSaveWithRuntime,
  getSettingsButtonViewWithRuntime,
} from './settings-startup.js';

export const id = 'application/startup';

export function install($game) {
  // Original statement 1078, HTML line 68670
  $game.addInitializer(1078, function () {
    $game.initialize('设置按钮_主菜单', getSettingsButtonViewWithRuntime($game));
  });

  // Original statement 1079, HTML line 68671
  $game.addInitializer(1079, function () {
    bindSettingsOpenWithRuntime($game);
  });

  // Original statement 1080, HTML line 68673
  $game.addInitializer(1080, function () {
    bindSettingsCloseWithRuntime($game);
  });

  // Original statement 1081, HTML line 68674
  $game.addInitializer(1081, function () {
    bindSettingsSaveWithRuntime($game);
  });

  // Original statement 1082, HTML line 68675
  $game.addInitializer(1082, function () {
    $game.rules.settings.加载设置.call(void 0);
  });

  // Original statement 1083, HTML line 68676
  $game.addInitializer(1083, function () {
    $game.state.world.当前层数 = null;
  });

  // Original statement 1084, HTML line 68677
  $game.addInitializer(1084, function () {
    $game.rules.menu.显示主菜单.call(void 0);
  });

  // Original statement 1096, HTML line 68732
  $game.addInitializer(1096, function () {
    $game.rules.catalog.注册全局类.call(void 0);
  });

  // Original statement 1097, HTML line 68733
  $game.addInitializer(1097, function () {
    $game.state.game.游戏设置.emojiCDN是否可用 = true;
  });

  // Original statement 1098, HTML line 68734
  $game.addInitializer(1098, function () {
    $game.platform.setTimeout.call(
      void 0,
      () => {
        $game.rules.foundation.初始化创意工坊.call(void 0);
      },
      500,
    );
  });

  //进入教程层();
  //切换楼层(0);
  //更新背包显示();
  //更新界面状态();
  //动画帧(); // 启动动画循环
}
