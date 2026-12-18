/** Legacy registrations only; editor policies live behind the application adapter. */
import {
  updateLocalEditorDoorOrientations,
  rotateLocalEditorConveyor,
  fillLocalEditorTerrain,
  paintLocalEditorBrush,
  placeLocalEditorSelection,
  findLocalNearestEditorRoom,
} from '../../application/editor-placement.js';

export const id = 'features/editor/placement';

export function install($game) {
  // Original statement 937, HTML line 57436
  $game.defineFunction('更新所有门朝向', function 更新所有门朝向() {
    return updateLocalEditorDoorOrientations($game);
  });

  // Original statement 938, HTML line 57452
  $game.defineFunction('旋转传送带', function 旋转传送带(传送带实例) {
    return rotateLocalEditorConveyor($game, 传送带实例);
  });

  // Original statement 939, HTML line 57466
  $game.addInitializer(939, function () {
    $game.initialize('上次切换', 0);
  });

  // Original statement 940, HTML line 57467
  $game.addInitializer(940, function () {
    $game.initialize('编辑器切换冷却', 200);
  });

  // Original statement 941, HTML line 57468
  $game.defineFunction('油漆桶填充', function 油漆桶填充(x, y, 选中项) {
    return fillLocalEditorTerrain($game, x, y, 选中项);
  });

  // Original statement 942, HTML line 57518
  $game.defineFunction('笔刷绘制', function 笔刷绘制(中心X, 中心Y) {
    return paintLocalEditorBrush($game, 中心X, 中心Y);
  });

  // Original statement 943, HTML line 57562
  $game.defineFunction('编辑器放置逻辑', function 编辑器放置逻辑(横坐标, 纵坐标) {
    return placeLocalEditorSelection($game, 横坐标, 纵坐标);
  });

  // Original statement 944, HTML line 57856
  $game.defineFunction('寻找最近的房间', function 寻找最近的房间(x, y) {
    return findLocalNearestEditorRoom($game, x, y);
  });
}
