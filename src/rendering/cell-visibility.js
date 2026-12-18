const pendingEntries = new WeakMap();

/** An entry is only a view hint for the lifetime of this actor's current glide. */
export function previewRoomEntries(actor, rooms) {
  const before = pendingEntries.get(actor);
  if (!rooms?.size) return pendingEntries.delete(actor);
  if (before?.rooms.size === rooms.size && [...rooms].every((id) => before.rooms.has(id))) {
    before.animation = actor.playerAnimation;
    return false;
  }
  pendingEntries.set(actor, { rooms, animation: actor.playerAnimation });
  return true;
}

function activeEntry(actor) {
  const entry = pendingEntries.get(actor);
  if (entry && entry.animation === actor.playerAnimation && entry.animation?.等待移动确认) return entry;
}

export function hasViewedRoom(actor, roomId) {
  return actor.visitedRooms.has(roomId) || activeEntry(actor)?.rooms.has(roomId) === true;
}

/** Maps cache by Set identity. Only copy when a provisional room actually changes the view. */
export function viewedRooms(actor) {
  const visited = actor.visitedRooms;
  const entry = activeEntry(actor);
  if (!entry) return visited;
  if (entry.source !== visited) {
    entry.source = visited;
    entry.view = new Set([...visited, ...entry.rooms]);
  }
  return entry.view;
}
