/**
 * Select a nearby cell for maze/world actors and objects.
 *
 * This is deliberately separate from the generic nearby-placement helper:
 * the legacy maze rule checks the four cardinal neighbors before the center,
 * and accepts only visited-room cells or unmapped cells.
 */
export function findMazeDungeonPlacement(ports, centerX, centerY) {
  const directions = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, 0],
  ];
  for (const [dx, dy] of directions) {
    const x = centerX + dx;
    const y = centerY + dy;
    if (
      x >= 0 &&
      x < ports.world.dungeonSize &&
      y >= 0 &&
      y < ports.world.dungeonSize &&
      ports.placement.isAvailable.call(void 0, x, y, false) &&
      (ports.world.visitedRooms.has(ports.world.roomMap[y][x]) || ports.world.roomMap[y][x] == -1)
    ) {
      return { x, y };
    }
  }
  return null;
}
