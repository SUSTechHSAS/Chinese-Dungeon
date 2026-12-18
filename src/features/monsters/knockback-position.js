/** Find the farthest legal cell along one knockback ray. */
export function findMonsterKnockbackPosition(
  monster,
  startX,
  startY,
  directionX,
  directionY,
  maxDistance,
  ports,
) {
  let farthest = { x: startX, y: startY };
  // Some attack skills use this geometry helper with the victim's coordinates.
  if (monster.固定位置 && monster.x === startX && monster.y === startY) return farthest;
  if (directionX === 0 && directionY === 0) return farthest;

  for (let distance = 1; distance <= maxDistance + 1; distance++) {
    const x = startX + directionX * distance;
    const y = startY + directionY * distance;
    if (x < 0 || x >= ports.world.getDungeonSize() || y < 0 || y >= ports.world.getDungeonSize()) break;

    const isLineMovePossible = ports.movement.getStraightLineFeasibility();
    if (!Reflect.apply(isLineMovePossible, undefined, [startX, startY, x, y, true])) break;
    // With several players nobody is flung onto a player's cell (bugfix audit coop-player-cells);
    // passing over one stays possible.
    if (Reflect.apply(monster.位置合法, monster, [x, y, false]) && !ports.world.isBodyAt?.(x, y))
      farthest = { x, y };
  }
  return farthest;
}
