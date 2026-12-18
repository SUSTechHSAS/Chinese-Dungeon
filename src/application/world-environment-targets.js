import { getLocalActor, getLocalActorScope } from './actor-directory.js';
import { isWorldActor, playerBodies } from './actor-rules.js';
import { isWorldActorDowned } from './world-actors.js';
import { isWorldActorPresent } from './world-actor-presence.js';

/** Weather and ground contacts act on present, standing native bodies, not retained identities.
 * Keep the ordinary local path unchanged, including the original single-player death callbacks. */
export function isWorldEnvironmentTarget(runtime, actor) {
  if (actor === getLocalActor(runtime)) return runtime.players?.localIsObserver !== true;
  return (
    isWorldActor(runtime, actor) && isWorldActorPresent(runtime, actor) && !isWorldActorDowned(runtime, actor)
  );
}

/** Registration order is preserved; filtering neither advances RNG nor changes ownership. */
export function worldEnvironmentTargets(runtime) {
  return playerBodies(runtime).filter((actor) => isWorldEnvironmentTarget(runtime, actor));
}

/** A ground contact already knows its entrant. Retained coordinates must not select a different
 * native body; ordinary local/custom directory resolution keeps its original callback order. */
export function worldEnvironmentContactActors(runtime, actor) {
  if (isWorldActor(runtime, actor)) return isWorldEnvironmentTarget(runtime, actor) ? [actor] : [];
  if (runtime.players?.localIsObserver === true) return [];
  return getLocalActorScope(runtime).actors;
}
