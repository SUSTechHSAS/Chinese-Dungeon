/** Pure display helpers for other players online (used by rendering and features/network/party). */
export const REMOTE_MOVE_MS = 90;
export const PING_LIFETIME_MS = 4000;
export const CHAT_BUBBLE_MS = 6000;

/**
 * Where to draw a remote player at `now`, never past the target. A glide from rest eases out over
 * REMOTE_MOVE_MS; while updates keep arriving (held movement), each glide is linear over the
 * observed update interval (`glideMs`), so the player moves at a steady speed instead of lurching
 * at the start of every update.
 */
export function visualPosition(player, now) {
  const duration = player.glideMs ?? player.easeMs ?? REMOTE_MOVE_MS;
  const elapsed = now - (player.movedAt ?? -Infinity);
  if (!(elapsed < duration) || !Number.isFinite(player.fromX)) return { x: player.x, y: player.y };
  const t = Math.max(0, elapsed / duration);
  const eased = player.glideMs === undefined ? t * (2 - t) : t;
  return {
    x: player.fromX + (player.x - player.fromX) * eased,
    y: player.fromY + (player.y - player.fromY) * eased,
  };
}

/** Health share 0..1 from the optional roster fields, or null when the server sends none. */
export function healthShare(player) {
  const health = Number(player.生命);
  const max = Number(player.最大生命);
  if (!Number.isFinite(health) || !(max > 0)) return null;
  return Math.max(0, Math.min(1, health / max));
}
