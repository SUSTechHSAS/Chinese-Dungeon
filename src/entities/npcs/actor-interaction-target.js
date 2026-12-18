/** NPC instances whose interaction entry accepts an explicit actor. */
const actorTargets = new WeakSet();

export function markActorInteractionTarget(item) {
  if (item && typeof item === 'object') actorTargets.add(item);
  return item;
}

export function isActorInteractionTarget(item) {
  return actorTargets.has(item);
}
