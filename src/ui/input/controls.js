import { handleResizeWithRuntime } from '../../application/resize.js';
import {
  bindResizeListenerWithRuntime,
  invokeInitialResizeWithRuntime,
} from '../../application/resize-events.js';
import {
  controlMovementForRuntime,
  startControlMovementForRuntime,
  stopControlMovementForRuntime,
} from '../../application/player-control-movement.js';

/**
 * ui/input/controls
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'ui/input/controls';

export function install($game) {
  // 屏幕方向检测
  // Original statement 549, HTML line 38210
  $game.addInitializer(549, function () {
    $game.initialize('resizeTimer', undefined);
  });

  // Original statement 550, HTML line 38211
  $game.defineFunction('handleResize', function handleResize() {
    return handleResizeWithRuntime($game);
  });

  // Original statement 551, HTML line 38220
  $game.addInitializer(551, function () {
    bindResizeListenerWithRuntime($game);
  });

  // Original statement 552, HTML line 38221
  $game.addInitializer(552, function () {
    invokeInitialResizeWithRuntime($game);
  });

  // Original statement 553, HTML line 38223
  $game.defineFunction('开始移动', function 开始移动() {
    return startControlMovementForRuntime($game);
  });

  // Original statement 554, HTML line 38227
  $game.defineFunction('控制键处理移动', function 控制键处理移动(PC = false, actor) {
    return controlMovementForRuntime($game, PC, actor);
  });

  // Original statement 555, HTML line 38284
  $game.defineFunction('停止移动', function 停止移动(actor) {
    return stopControlMovementForRuntime($game, actor);
  });
}
