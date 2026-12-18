import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { isWorldActorPresent } from './world-actor-presence.js';

/** Earned damage credit may outlive presence; picking up ground loot may not. */
export function canCollectAfterMonsterDeath(runtime, actor) {
  if (
    !runtime ||
    runtime.disposed ||
    !actor ||
    !(actor.attributes?.当前生命值 > 0) ||
    !isWorldActorPresent(runtime, actor)
  )
    return false;
  if (actor === getLocalActor(runtime)) return runtime.players?.localIsObserver !== true;
  return isWorldActor(runtime, actor);
}
