/** Pure axis-only movement feasibility; runtime values arrive through ports. */

export function canMoveInStraightLine(fromX, fromY, toX, toY, 未解锁房间视作障碍 = false, ports) {
  const dx = toX - fromX;
  const dy = toY - fromY;

  if (dx !== 0 && dy !== 0) return false;

  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  const dirX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const dirY = dy > 0 ? 1 : dy < 0 ? -1 : 0;

  for (let i = 1; i <= steps; i++) {
    const x = fromX + dirX * i;
    const y = fromY + dirY * i;

    const dungeonSize = ports.world.getDungeonSize();
    if (x < 0 || x >= dungeonSize || y < 0 || y >= dungeonSize) return false;

    const checkMovement = ports.movement.getFeasibility();
    if (!Reflect.apply(checkMovement, undefined, [x - dirX, y - dirY, x, y, 未解锁房间视作障碍])) {
      return false;
    }
  }

  return true;
}
