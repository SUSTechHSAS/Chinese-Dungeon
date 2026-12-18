import { findAStarPath } from '../world/pathfinding.js';

/** A bounded alternate route; occupied targets are approachable, never an occupied landing. */
export function findPetDetourPath(ports, startX, startY, endX, endY, maxSteps = 999) {
  const size = ports.world.size;
  if (
    !Number.isSafeInteger(size) ||
    size < 1 ||
    ![startX, startY, endX, endY].every(
      (value) => Number.isSafeInteger(value) && value >= 0 && value < size,
    ) ||
    !Number.isFinite(maxSteps) ||
    maxSteps <= 0
  )
    return [];
  const available = ports.placement.isAvailable;
  const isTarget = (x, y) => x === endX && y === endY;
  // The original path budget is a depth limit, not a maximum following distance.
  // Shared A* already caps processed nodes at 1500 and can reach a distant owner efficiently.
  const path =
    findAStarPath(
      {
        ...ports,
        portals: {
          canMoveAdjacent(x, y, nextX, nextY) {
            const room = ports.world.roomMap[nextY]?.[nextX];
            if (!ports.world.visitedRooms.has(room) && room !== -1) return false;
            if (!ports.portals.canMoveAdjacent(x, y, nextX, nextY)) return false;
            if (ports.isSolidItem?.(nextX, nextY)) return false;
            return isTarget(nextX, nextY) || available(nextX, nextY, false, true);
          },
        },
      },
      startX,
      startY,
      endX,
      endY,
      Math.min(size * size, Math.floor(maxSteps)),
    ) ?? [];
  if (path.length > 1 && !available(endX, endY, false, true)) path.pop();
  return path;
}
