/**
 * ui/input/touch
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'ui/input/touch';

export function install($game) {
  // Original statement 260, HTML line 8862
  $game.defineFunction('handleCanvasTouchStart', function handleCanvasTouchStart(e) {
    return handleCanvasTouchStartForRuntime($game, e);
  });

  // Original statement 261, HTML line 8909
  $game.defineFunction('handleCanvasTouchMove', function handleCanvasTouchMove(e) {
    return handleCanvasTouchMoveForRuntime($game, e);
  });

  // Original statement 262, HTML line 8958
  $game.defineFunction('handleCanvasTouchEnd', function handleCanvasTouchEnd(e) {
    return handleCanvasTouchEndForRuntime($game, e);
  });

  // Original statement 263, HTML line 8993
  $game.defineFunction('processSwipeMove', function processSwipeMove() {
    return processSwipeMoveForRuntime($game);
  });

  // Original statement 264, HTML line 9019
  $game.addInitializer(264, function () {
    bindCanvasTouchStartWithRuntime($game);
  });

  // Original statement 265, HTML line 9023
  $game.addInitializer(265, function () {
    bindCanvasTouchMoveWithRuntime($game);
  });

  // Original statement 266, HTML line 9024
  $game.addInitializer(266, function () {
    bindCanvasTouchEndWithRuntime($game);
  });

  // Original statement 267, HTML line 9025
  $game.addInitializer(267, function () {
    bindCanvasTouchCancelWithRuntime($game);
  });
  // 处理触摸取消事件
  // Original statement 268, HTML line 9026
  $game.addInitializer(268, function () {
    bindCanvasClickWithRuntime($game);
  });

  // Original statement 269, HTML line 9027
  $game.addInitializer(269, function () {
    bindCanvasWheelWithRuntime($game);
  });

  // Original statement 270, HTML line 9028
  $game.defineFunction('handleCanvasWheelZoom', function handleCanvasWheelZoom(event) {
    return handleCanvasWheelZoomForRuntime($game, event);
  });
}
import {
  handleCanvasTouchEndForRuntime,
  handleCanvasTouchMoveForRuntime,
  handleCanvasTouchStartForRuntime,
  handleCanvasWheelZoomForRuntime,
  processSwipeMoveForRuntime,
} from '../../application/canvas-gestures.js';
import {
  bindCanvasClickWithRuntime,
  bindCanvasTouchCancelWithRuntime,
  bindCanvasTouchEndWithRuntime,
  bindCanvasTouchMoveWithRuntime,
  bindCanvasTouchStartWithRuntime,
  bindCanvasWheelWithRuntime,
} from '../../application/canvas-events.js';
