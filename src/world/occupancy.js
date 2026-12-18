/** world/occupancy: registrations grouped by their actual responsibility. */
import { clearRoomContentsWithRuntime } from '../application/room-cleanup.js';

export const id = 'world/occupancy';

export function install($game) {
  // Original statement 971; source retained in content-manifest.json
  $game.defineFunction('清空房间内容', function 清空房间内容(房间) {
    return clearRoomContentsWithRuntime($game, 房间);
  });
}
