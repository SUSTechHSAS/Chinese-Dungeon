/**
 * features/game/events
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { triggerGameEventForRuntime } from '../../application/game-events.js';

export const id = 'features/game/events';

export function install($game) {
  // Original statement 645, HTML line 43180
  $game.defineFunction('触发游戏事件', function 触发游戏事件(事件类型, 事件坐标) {
    return triggerGameEventForRuntime($game, 事件类型, 事件坐标);
  });
}
