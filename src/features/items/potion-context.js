import { getItemOwner, resolveItemDomain, copyItemContext } from './ownership.js';
import { createActorStatusType } from '../player/actor-status-effect.js';
import { isPlayerContext } from '../player/context.js';

/** A branded actor is not a monster target; raw position objects remain the legacy API. */
export function normalizePotionTarget(actor, target) {
  if (target === actor) return actor.position;
  if (isPlayerContext(target)) throw new TypeError('Potion target belongs to another actor');
  return target;
}

/** Bound potions never select the legacy status constructor, even if a caller supplies one. */
export function resolvePotionScope(item, createLocal) {
  const scope = resolveItemDomain(item, 'potion', createLocal);
  if (!getItemOwner(item)) return { ...scope, owned: false };
  const { actor, ports } = scope;
  return {
    actor,
    ports,
    owned: true,
    bindSource: (source) => copyItemContext(item, source),
    getStatusType: () =>
      ports.getOwnedStatusType ? ports.getOwnedStatusType() : createActorStatusType(actor, ports.status),
  };
}
