export const nearbyPlacementOffsets = Object.freeze(
  [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
    [1, -1],
    [1, 1],
    [-1, 1],
    [-1, -1],
  ].map(Object.freeze),
);

/**
 * Select a cell without creating, cloning, or placing an entity.
 * Origin and bounds are read lazily because game callbacks can change them.
 * Only the center check ignores the player; neighbors use the policy default.
 */
export function findNearbyPlacement({ getOrigin, getSize, isAvailable }) {
  const center = getOrigin();
  if (isAvailable(center.x, center.y, false)) return center;

  for (const [dx, dy] of nearbyPlacementOffsets) {
    const origin = getOrigin();
    const x = origin.x + dx;
    const y = origin.y + dy;
    if (x < 0 || x >= getSize() || y < 0 || y >= getSize()) continue;
    if (isAvailable(x, y)) return { x, y };
  }
  return null;
}
