import { drawLocalWorldMap } from '../../application/world-map-render.js';
import { bindWorldMapControlWithRuntime } from '../../application/world-map-control-events.js';
import { getWorldMapElementWithRuntime } from '../../application/world-map-elements.js';
import { getLocalWorldMapInteractionPorts } from '../../application/world-map-interaction.js';
import {
  openWorldMap,
  closeWorldMap,
  toggleWorldMapMarker,
  toggleWorldMapTeleport,
  updateWorldMapFloorDisplay,
  addWorldMapListeners,
  removeWorldMapListeners,
} from '../../ui/world-map/session.js';
import { switchWorldMapFloor, drawWorldMapLoop } from './session.js';
import {
  showWorldMapClickInfo,
  startWorldMapDrag,
  centerWorldMap,
  zoomWorldMap,
  moveWorldMapDrag,
  endWorldMapDrag,
  zoomWorldMapWheel,
  startWorldMapTouch,
  moveWorldMapTouch,
  endWorldMapTouch,
  showWorldMapHoverInfo,
} from '../../ui/world-map/interaction.js';
/**
 * features/world-map/controller
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/world-map/controller';

export function install($game) {
  // Original statement 213, HTML line 7792
  $game.addInitializer(213, function () {
    $game.initialize('大地图画布', getWorldMapElementWithRuntime($game, '大地图画布'));
  });

  // Original statement 214, HTML line 7793
  $game.addInitializer(214, function () {
    $game.initialize('大地图画布容器', getWorldMapElementWithRuntime($game, '大地图画布容器'));
  });

  // Original statement 215, HTML line 7794
  $game.addInitializer(215, function () {
    $game.initialize('大地图遮罩', getWorldMapElementWithRuntime($game, '大地图遮罩'));
  });

  // Original statement 216, HTML line 7795
  $game.addInitializer(216, function () {
    $game.initialize('大地图信息', getWorldMapElementWithRuntime($game, '大地图信息'));
  });

  // Original statement 217, HTML line 7797
  $game.addInitializer(217, function () {
    bindWorldMapControlWithRuntime($game, 'open');
  });

  // Original statement 218, HTML line 7798
  $game.addInitializer(218, function () {
    bindWorldMapControlWithRuntime($game, 'close');
  });

  // Original statement 219, HTML line 7799
  $game.addInitializer(219, function () {
    bindWorldMapControlWithRuntime($game, 'zoomIn');
  });

  // Original statement 220, HTML line 7800
  $game.addInitializer(220, function () {
    bindWorldMapControlWithRuntime($game, 'zoomOut');
  });

  // Original statement 221, HTML line 7801
  $game.addInitializer(221, function () {
    bindWorldMapControlWithRuntime($game, 'center');
  });

  // Original statement 222, HTML line 7802
  $game.addInitializer(222, function () {
    bindWorldMapControlWithRuntime($game, 'previousFloor');
  });

  // Original statement 223, HTML line 7803
  $game.addInitializer(223, function () {
    bindWorldMapControlWithRuntime($game, 'nextFloor');
  });

  // Original statement 224, HTML line 7804
  $game.addInitializer(224, function () {
    bindWorldMapControlWithRuntime($game, 'marker');
  });

  // Original statement 225, HTML line 7805
  $game.addInitializer(225, function () {
    bindWorldMapControlWithRuntime($game, 'teleport');
  });

  // Original statement 226, HTML line 7807
  $game.defineFunction('大地图点击信息', function 大地图点击信息(事件) {
    return showWorldMapClickInfo(getLocalWorldMapInteractionPorts($game), 事件);
  });

  // Original statement 227, HTML line 7836
  $game.defineFunction('打开大地图', function 打开大地图() {
    return openWorldMap(getLocalWorldMapInteractionPorts($game));
  });

  // Original statement 228, HTML line 7874
  $game.defineFunction('切换大地图标记模式', function 切换大地图标记模式() {
    return toggleWorldMapMarker(getLocalWorldMapInteractionPorts($game));
  });

  // Original statement 229, HTML line 7895
  $game.defineFunction('切换大地图传送模式', function 切换大地图传送模式() {
    return toggleWorldMapTeleport(getLocalWorldMapInteractionPorts($game));
  });

  // Original statement 230, HTML line 7916
  $game.defineFunction('切换大地图楼层', function 切换大地图楼层(方向) {
    return switchWorldMapFloor(getLocalWorldMapInteractionPorts($game), 方向);
  });

  // Original statement 231, HTML line 7932
  $game.defineFunction('更新大地图楼层显示', function 更新大地图楼层显示() {
    return updateWorldMapFloorDisplay(getLocalWorldMapInteractionPorts($game));
  });

  // Original statement 232, HTML line 7941
  $game.defineFunction('绘制大地图', function 绘制大地图() {
    return drawLocalWorldMap($game);
  });

  // Original statement 233, HTML line 8340
  $game.defineFunction('大地图拖拽开始', function 大地图拖拽开始(事件) {
    return startWorldMapDrag(getLocalWorldMapInteractionPorts($game), 事件);
  });

  // Original statement 234, HTML line 8414
  $game.defineFunction('关闭大地图', function 关闭大地图() {
    return closeWorldMap(getLocalWorldMapInteractionPorts($game));
  });

  // Original statement 235, HTML line 8439
  $game.defineFunction('绘制大地图循环', function 绘制大地图循环() {
    return drawWorldMapLoop(getLocalWorldMapInteractionPorts($game));
  });

  // Original statement 236, HTML line 8446
  $game.defineFunction('居中大地图', function 居中大地图(带动画) {
    return centerWorldMap(getLocalWorldMapInteractionPorts($game), 带动画);
  });

  // Original statement 237, HTML line 8471
  $game.defineFunction(
    '调整大地图缩放',
    function 调整大地图缩放(缩放因子, 缩放中心X = null, 缩放中心Y = null) {
      return zoomWorldMap(getLocalWorldMapInteractionPorts($game), 缩放因子, 缩放中心X, 缩放中心Y);
    },
  );

  // Original statement 238, HTML line 8493
  $game.defineFunction('大地图拖拽移动', function 大地图拖拽移动(事件) {
    return moveWorldMapDrag(getLocalWorldMapInteractionPorts($game), 事件);
  });

  // Original statement 239, HTML line 8515
  $game.defineFunction('大地图拖拽结束', function 大地图拖拽结束(事件) {
    return endWorldMapDrag(getLocalWorldMapInteractionPorts($game), 事件);
  });

  // Original statement 240, HTML line 8527
  $game.defineFunction('大地图滚轮缩放', function 大地图滚轮缩放(事件) {
    return zoomWorldMapWheel(getLocalWorldMapInteractionPorts($game), 事件);
  });

  // Original statement 241, HTML line 8536
  $game.addInitializer(241, function () {
    $game.initialize('大地图上次触摸距离', 0);
  });

  // Original statement 242, HTML line 8537
  $game.defineFunction('大地图触摸开始', function 大地图触摸开始(事件) {
    return startWorldMapTouch(getLocalWorldMapInteractionPorts($game), 事件);
  });

  // Original statement 243, HTML line 8549
  $game.defineFunction('大地图触摸移动', function 大地图触摸移动(事件) {
    return moveWorldMapTouch(getLocalWorldMapInteractionPorts($game), 事件);
  });

  // Original statement 244, HTML line 8569
  $game.defineFunction('大地图触摸结束', function 大地图触摸结束(事件) {
    return endWorldMapTouch(getLocalWorldMapInteractionPorts($game), 事件);
  });

  // Original statement 245, HTML line 8578
  $game.defineFunction('添加大地图事件监听', function 添加大地图事件监听() {
    return addWorldMapListeners(getLocalWorldMapInteractionPorts($game));
  });

  // Original statement 246, HTML line 8590
  $game.defineFunction('移除大地图事件监听', function 移除大地图事件监听() {
    return removeWorldMapListeners(getLocalWorldMapInteractionPorts($game));
  });

  // Original statement 247, HTML line 8602
  $game.defineFunction('大地图悬停信息', function 大地图悬停信息(事件) {
    return showWorldMapHoverInfo(getLocalWorldMapInteractionPorts($game), 事件);
  });
}
