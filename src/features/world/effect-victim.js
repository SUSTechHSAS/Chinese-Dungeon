/**
 * features/world/effect-victim
 * Which actor a world-authored effect hits: traps, bombs, altars, weather and hazards. A cell-based
 * effect asks who stands there; a caster-based effect is resolved by its own domain. The helper
 * takes the actor list itself, so callers pass `getLocalActorScope($game).actors` unchanged.
 */

/** The actor whose body stands on a cell, or null. */
export function actorAtBody(actors, x, y) {
  if (!Array.isArray(actors)) return null;
  return actors.find((actor) => x === actor.position.x && y === actor.position.y) ?? null;
}

/** The nearest registered actor to a cell; used when the effect has no exact occupant. */
export function nearestActorTo(actors, x, y) {
  let nearest = null;
  let distance = Infinity;
  for (const actor of Array.isArray(actors) ? actors : []) {
    const 距离 = Math.abs(x - actor.position.x) + Math.abs(y - actor.position.y);
    if (距离 < distance) {
      distance = 距离;
      nearest = actor;
    }
  }
  return nearest;
}

/** Traps, bombs, altars and weather own their cell: the body standing there is the victim. */
export function victimAtCell(actors, x, y) {
  return actorAtBody(actors, x, y) ?? nearestActorTo(actors, x, y);
}
