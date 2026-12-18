import { resolveWeaponScope } from './weapon-domain.js';
import { assertItemOwner } from '../features/items/ownership.js';
import { useRocketLauncher } from '../features/combat/rocket-launcher.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import {
  createWorldRocketLauncherScope,
  isCompletedWorldActorDelayedContinuation,
} from './world-actor-delayed-weapons.js';

export function useRocketLauncherForRuntime(runtime, item, actor, user) {
  if (actor == null) throw new TypeError('Rocket launcher requires an explicit actor');
  if (actor !== getLocalActor(runtime) && !isWorldActor(runtime, actor))
    throw new TypeError('Rocket launcher only supports this runtime local actor');
  assertItemOwner(actor, item);
  const scope = resolveWeaponScope(item, runtime);
  if (scope.actor !== actor) throw new TypeError('Rocket launcher received a foreign weapon scope');
  return useRocketLauncherWithScope(runtime, scope, user === undefined ? actor.position : user);
}

export function useRocketLauncherWithScope(runtime, scope, user) {
  const worldActor = isWorldActor(runtime, scope.actor);
  if (worldActor && isCompletedWorldActorDelayedContinuation(runtime, scope)) return 0;
  const execution = worldActor ? createWorldRocketLauncherScope(runtime, scope) : scope;
  return useRocketLauncher(execution, undefined, undefined, user ?? scope.actor.position);
}
