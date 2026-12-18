import { updateRoomCountWithRuntime } from '../../application/room-count.js';

/** ui/hud/room-count: project visited-room state into its HUD label. */
export const id = 'ui/hud/room-count';

export function install($game) {
  // Original statement 566, HTML line 38394
  $game.defineFunction('更新界面状态', function 更新界面状态() {
    return updateRoomCountWithRuntime($game);
  });
}
