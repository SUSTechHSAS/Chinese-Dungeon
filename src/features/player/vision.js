/** Legacy cave policy; other modes can supply a different radius and path policy. */
export const caveVisionRadius = 5;

/**
 * Record exploration on the supplied actor, not on shared dungeon cells.
 * Path and reveal callbacks are actor-selected; a local view adapter may still
 * publish legacy cell flags. Keep live position/size reads and row-major order:
 * callbacks can move the actor or replace the exploration set mid-scan.
 */
export function revealPlayerVision(actor, world, effects, radius) {
  for (let y = actor.position.y - radius; y <= actor.position.y + radius; y++) {
    for (let x = actor.position.x - radius; x <= actor.position.x + radius; x++) {
      if (x < 0 || x >= world.size || y < 0 || y >= world.size) continue;
      if (Math.pow(x - actor.position.x, 2) + Math.pow(y - actor.position.y, 2) <= radius * radius) {
        if (
          effects
            .getPath(actor)
            .call(void 0, actor.position.x, actor.position.y, x, y, radius, false, false, false)
        ) {
          effects.onReveal?.(actor, x, y);
          actor.revealedCells.add(`${x},${y}`);
        }
      }
    }
  }
}
