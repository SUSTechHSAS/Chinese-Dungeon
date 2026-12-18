import {
  cycleLocalEditorToolbarMode,
  applyLocalEditorToolbarMode,
  enterLocalEditor,
  initializeLocalEditorToolbar,
} from '../../application/editor-lifecycle.js';
import {
  forwardEditorMouseEventWithRuntime,
  forwardEditorTouchEventWithRuntime,
} from '../../application/editor-input-events.js';

/**
 * features/editor/lifecycle
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/editor/lifecycle';

export function install($game) {
  // Original statement 911, HTML line 56563
  $game.defineFunction('切换编辑器工具栏模式', function 切换编辑器工具栏模式() {
    return cycleLocalEditorToolbarMode($game);
  });

  // Original statement 912, HTML line 56571
  $game.defineFunction('应用编辑器工具栏模式', function 应用编辑器工具栏模式() {
    return applyLocalEditorToolbarMode($game);
  });

  // Original statement 913, HTML line 56606
  $game.defineFunction('编辑器鼠标按下处理', function 编辑器鼠标按下处理(e) {
    forwardEditorMouseEventWithRuntime($game, e, 'start');
  });

  // Original statement 914, HTML line 56607
  $game.defineFunction('编辑器鼠标移动处理', function 编辑器鼠标移动处理(e) {
    forwardEditorMouseEventWithRuntime($game, e, 'move');
  });

  // Original statement 915, HTML line 56608
  $game.defineFunction('编辑器鼠标抬起处理', function 编辑器鼠标抬起处理(e) {
    forwardEditorMouseEventWithRuntime($game, e, 'end');
  });

  // Original statement 916, HTML line 56609
  $game.defineFunction('编辑器触摸开始处理', function 编辑器触摸开始处理(e) {
    forwardEditorTouchEventWithRuntime($game, e, 'start', 'touches');
  });

  // Original statement 917, HTML line 56610
  $game.defineFunction('编辑器触摸移动处理', function 编辑器触摸移动处理(e) {
    forwardEditorTouchEventWithRuntime($game, e, 'move', 'touches');
  });

  // Original statement 918, HTML line 56611
  $game.defineFunction('编辑器触摸结束处理', function 编辑器触摸结束处理(e) {
    forwardEditorTouchEventWithRuntime($game, e, 'end', 'changedTouches');
  });

  // Original statement 919, HTML line 56612
  $game.defineFunction('进入地图编辑器', function 进入地图编辑器() {
    return enterLocalEditor($game);
  });

  // Original statement 920, HTML line 56679
  $game.defineFunction('初始化编辑器工具栏', function 初始化编辑器工具栏() {
    return initializeLocalEditorToolbar($game);
  });
}
