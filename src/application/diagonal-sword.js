import { resolveWeaponScope } from './weapon-domain.js';
import { assertItemOwner } from '../features/items/ownership.js';
import { useDiagonalSword } from '../features/combat/diagonal-sword.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';

export function useDiagonalSwordForRuntime(runtime, item, actor, user) {
  if (actor == null) throw new TypeError('Diagonal sword requires an explicit actor');
  if (actor !== getLocalActor(runtime) && !isWorldActor(runtime, actor))
    throw new TypeError('Diagonal sword only supports this runtime local actor');
  assertItemOwner(actor, item);
  const scope = resolveWeaponScope(item, runtime);
  if (scope.actor !== actor) throw new TypeError('Diagonal sword received a foreign weapon scope');
  return useDiagonalSword(scope, user === undefined ? actor.position : user);
}
