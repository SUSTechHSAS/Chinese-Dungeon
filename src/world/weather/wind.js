import { enterSpecialRoomFromLegacyWithRuntime } from '../../application/special-room-entry.js';
import { processLocalWindEffect, tryMoveLocalWindInstance } from '../../application/weather-wind.js';

/**
 * world/weather/wind
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'world/weather/wind';

export function install($game) {
  // Original statement 667, HTML line 44282
  $game.defineFunction('尝试进入特殊房间', function 尝试进入特殊房间(x, y, actor) {
    return enterSpecialRoomFromLegacyWithRuntime($game, x, y, actor);
  });

  // Original statement 668, HTML line 44309
  $game.defineFunction('尝试执行吹动', function 尝试执行吹动(实例, 移动计划, 已执行, 风向DX, 风向DY) {
    return tryMoveLocalWindInstance($game, 实例, 移动计划, 已执行, 风向DX, 风向DY);
  });

  // Original statement 669, HTML line 44434
  $game.defineFunction('处理大风效果', function 处理大风效果() {
    return processLocalWindEffect($game);
  });
}
