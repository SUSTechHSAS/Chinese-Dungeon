import { getItemOwner, resolveItemDomain } from '../items/ownership.js';
import { createActorStatusType } from '../player/actor-status-effect.js';

/** Resolve an armor instance's explicit domain; only unbound instances may use the local bridge. */
export function resolveArmorScope(item, createLocal) {
  const scope = resolveItemDomain(item, 'armor', createLocal);
  if (!getItemOwner(item)) return scope;
  const { actor, ports } = scope;
  return {
    actor,
    ports,
    // An owned armor never accepts a supplied legacy constructor as a fallback.
    getStatusType: () => createActorStatusType(actor, ports.status),
  };
}
