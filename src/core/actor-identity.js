const actorContexts = new WeakSet();

/** Mark an explicitly owned executable actor context; snapshots never enter this set. */
export function markActorContext(actor) {
  if (!actor || typeof actor !== 'object') throw new TypeError('Actor context must be an object');
  actorContexts.add(actor);
  return actor;
}

export function isActorContext(value) {
  return actorContexts.has(value);
}
