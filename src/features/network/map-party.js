import { isNativeAiName } from './ai-identity.js';

/** Group the view only. Keep the gameplay roster and every individual rescue target intact. */
export function groupPartyMarkers(players, positionOf) {
  const cells = new Map();
  for (const player of players) {
    const position = positionOf?.(player) ?? player;
    // Only merge settled bodies. In-flight teammates may still approach from different sides.
    const key = position.x === player.x && position.y === player.y
      ? player.y * 512 + player.x : player;
    const ai = isNativeAiName(player.名称) || isNativeAiName(player.id);
    const priority = (player.倒地 ? 2 : 0) + (ai ? 0 : 1);
    const existing = cells.get(key);
    if (existing) {
      existing.count++;
      if (existing.priority >= priority) continue;
    }
    cells.set(key, { player, position, priority, ai, count: existing?.count ?? 1 });
  }
  return cells.values();
}

export function partyMarkerLabel({ player, ai, count }) {
  const name = ai ? 'AI' : player.名称;
  if (typeof name !== 'string' || !name) return '';
  if (count === 1) return name;
  return ai ? 'AI×' + count : name + ' +' + (count - 1);
}

/** Public roster positions belong to the current shared floor, not historical map pages. */
export function selectMapPartyPlayers(players, { floor, currentFloor, size }) {
  if (floor !== currentFloor || !Number.isSafeInteger(size) || size < 1) return [];
  const seen = new Set();
  return (players ?? []).filter((player) => {
    if (
      !player ||
      typeof player.id !== 'string' ||
      seen.has(player.id) ||
      player.connected === false ||
      player.在线 === false ||
      (player.floor ?? player.层数 ?? currentFloor) !== floor ||
      !Number.isSafeInteger(player.x) ||
      !Number.isSafeInteger(player.y) ||
      player.x < 0 ||
      player.x >= size ||
      player.y < 0 ||
      player.y >= size
    )
      return false;
    seen.add(player.id);
    return true;
  });
}
