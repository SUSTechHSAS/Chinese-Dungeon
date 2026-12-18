import {
  bindCancelSiftingButtonWithRuntime,
  bindCloseSifterButtonWithRuntime,
  bindSifterButtonWithRuntime,
  bindStartSiftingButtonWithRuntime,
  getSeedSearchView,
} from '../../application/seed-search-events.js';

export const id = 'ui/seed-search/events';

export function install($game) {
  // Original statement 1037, HTML line 67218
  $game.addInitializer(1037, function () {
    $game.initialize('sifterButton', getSeedSearchView($game, '种子筛选器按钮'));
  });

  // Original statement 1038, HTML line 67219
  $game.addInitializer(1038, function () {
    bindSifterButtonWithRuntime($game);
  });

  // Original statement 1039, HTML line 67223
  $game.addInitializer(1039, function () {
    $game.initialize('closeSifterButton', getSeedSearchView($game, '关闭筛选器按钮'));
  });

  // Original statement 1040, HTML line 67224
  $game.addInitializer(1040, function () {
    bindCloseSifterButtonWithRuntime($game);
  });

  // Original statement 1041, HTML line 67228
  $game.addInitializer(1041, function () {
    $game.initialize('startSiftingButton', getSeedSearchView($game, '开始筛选按钮'));
  });

  // Original statement 1042, HTML line 67229
  $game.addInitializer(1042, function () {
    bindStartSiftingButtonWithRuntime($game);
  });

  // Original statement 1043, HTML line 67233
  $game.addInitializer(1043, function () {
    $game.initialize('cancelSiftingButton', getSeedSearchView($game, '取消筛选按钮'));
  });

  // Original statement 1044, HTML line 67234
  $game.addInitializer(1044, function () {
    bindCancelSiftingButtonWithRuntime($game);
  });
}
