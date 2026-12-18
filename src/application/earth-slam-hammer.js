import { resolveWeaponScope } from './weapon-domain.js';
import { assertItemOwner } from '../features/items/ownership.js';
import { useEarthSlamHammer } from '../features/combat/earth-slam-hammer.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';

export function useEarthSlamHammerForRuntime(runtime, item, actor, user) {
  if (actor == null) throw new TypeError('Earth slam hammer requires an explicit actor');
  if (actor !== getLocalActor(runtime) && !isWorldActor(runtime, actor))
    throw new TypeError('Earth slam hammer only supports this runtime local actor');
  assertItemOwner(actor, item);
  const scope = resolveWeaponScope(item, runtime);
  if (scope.actor !== actor) throw new TypeError('Earth slam hammer received a foreign weapon scope');
  return useEarthSlamHammer(scope, user === undefined ? actor.position : user);
}
