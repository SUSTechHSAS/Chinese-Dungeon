import {
  dispatchCanvasMapClickWithRuntime,
  dispatchCanvasTouchClickWithRuntime,
} from '../../application/canvas-events.js';
import { showEndingPresentationForRuntime } from '../../application/ending-presentation.js';
import { detonateSmokeNetworkForRuntime } from '../../application/smoke-detonation.js';
import { bindVersionInfoWithRuntime, getVersionInfoElement } from '../../application/version-info.js';

/**
 * ui/input/canvas
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'ui/input/canvas';

export function install($game) {
  // Original statement 273, HTML line 9439
  $game.addInitializer(273, function () {
    $game.initialize('版本信息元素', getVersionInfoElement($game));
  });

  // Original statement 274, HTML line 9440
  $game.addInitializer(274, function () {
    bindVersionInfoWithRuntime($game);
  });

  // Original statement 275, HTML line 9458
  $game.defineFunction('处理地图点击', function 处理地图点击(e) {
    return dispatchCanvasTouchClickWithRuntime($game, e);
  });

  // Original statement 276, HTML line 9464
  $game.defineFunction('处理地图单击', function 处理地图单击(e) {
    dispatchCanvasMapClickWithRuntime($game, e);
  });

  // Original statement 278, HTML line 9715
  $game.addInitializer(278, function () {
    $game.initialize('旧编辑器状态', undefined);
  });

  // Original statement 410, HTML line 28116
  $game.addInitializer(410, function () {
    $game.initialize('调试输入数据', null);
  });

  // Original statement 411, HTML line 28117
  $game.addInitializer(411, function () {
    $game.initialize('调试无限生命', false);
  });

  // Original statement 412, HTML line 28118
  $game.addInitializer(412, function () {
    $game.initialize('调试无限能量', false);
  });

  // Original statement 496, HTML line 34897
  $game.addInitializer(496, function () {
    $game.initialize('游戏开始时间', null);
  });

  // Original statement 498, HTML line 34920
  $game.addInitializer(498, function () {
    $game.initialize('游戏事件日志', []);
  });

  // Original statement 501, HTML line 35005
  $game.defineFunction('显示结算界面', function 显示结算界面(是否胜利 = true, 死亡原因 = null, actor) {
    return showEndingPresentationForRuntime($game, actor, 是否胜利, 死亡原因);
  });

  // Original statement 518, HTML line 36818
  $game.defineFunction('引爆烟雾网络', function 引爆烟雾网络(起始烟雾, actor) {
    return detonateSmokeNetworkForRuntime($game, 起始烟雾, actor);
  });
}
