/** Public light is appearance only, never a private torch instance or an executable timer. */
export function isPublicPlayerLight(value) {
  return (
    value === null ||
    (value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Number.isFinite(value.radius) &&
      value.radius > 0 &&
      value.radius <= 1024 &&
      Number.isSafeInteger(value.floor) &&
      Object.keys(value).every((key) => key === 'radius' || key === 'floor'))
  );
}

export function validatePublicPlayerLights(players, world) {
  for (const player of players ?? []) {
    if (player.light == null) continue;
    if (
      !isPublicPlayerLight(player.light) ||
      player.light.floor !== world.当前层数 ||
      !Number.isSafeInteger(player.x) ||
      !Number.isSafeInteger(player.y) ||
      player.x < 0 ||
      player.y < 0 ||
      player.x >= world.地牢大小 ||
      player.y >= world.地牢大小 ||
      player.light.radius > 2 * (world.地牢大小 - 1)
    )
      throw new TypeError('Public player light is outside the published floor');
  }
}

export function copyPublicPlayerLights(players) {
  return players.map((player) =>
    player.light === undefined
      ? player
      : {
          ...player,
          light: player.light === null ? null : { ...player.light },
        },
  );
}
