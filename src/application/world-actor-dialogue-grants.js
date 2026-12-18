import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { bindItemContext, getItemOwner, releaseItemContext } from '../features/items/ownership.js';

// Only the synchronous, host-minted grant path can put an item in this table. The marker is
// deliberately separate from its ordinary ownership: an owned backpack item is not a grant.
const grants = new WeakMap();

function requireGrant(runtime, actor, item, phase = null) {
  const record = grants.get(item);
  if (
    !record ||
    record.runtime !== runtime ||
    record.actor !== actor ||
    (phase !== null && record.phase !== phase)
  )
    throw new TypeError('Dialogue item is not an admitted fresh grant');
  record.check();
  if (
    !isWorldActor(runtime, actor) ||
    itemDomainsFor(runtime, actor) !== record.domains ||
    actor.inventory !== record.inventory ||
    item.唯一标识 !== record.id ||
    item.自定义数据 !== record.data ||
    Object.getPrototypeOf(item) !== record.prototype ||
    getItemOwner(item) !== actor
  )
    throw new TypeError('Dialogue grant ownership or source changed');
  return record;
}

/** Bind the native instance before its collection hook, without installing membership wrappers. */
export function bindWorldActorDialogueGrant(runtime, actor, item, check) {
  if (typeof check !== 'function') throw new TypeError('Dialogue grant requires its host step guard');
  check();
  const domains = itemDomainsFor(runtime, actor);
  if (
    !domains?.inventory ||
    !isWorldActor(runtime, actor) ||
    !item ||
    typeof item !== 'object' ||
    getItemOwner(item) ||
    grants.has(item) ||
    runtime.players
      .list()
      .some((body) => [...body.inventory.values()].includes(item) || body.activePets.includes(item))
  )
    throw new TypeError('Dialogue grant requires a new, unowned native item');
  const record = {
    runtime,
    actor,
    item,
    check,
    domains,
    inventory: actor.inventory,
    id: item.唯一标识,
    data: item.自定义数据,
    prototype: Object.getPrototypeOf(item),
    // Potion collection resolves its potion domain; armor/weapon reads likewise must not
    // accidentally fall back to the observer while this native collection is in progress.
    base: {
      inventory: domains.inventory,
      potion: domains.potion,
      armor: domains.armor,
      weapon: domains.weapon,
    },
    phase: 'bound',
  };
  grants.set(item, record);
  try {
    bindItemContext(item, actor, record.base);
    requireGrant(runtime, actor, item, 'bound');
  } catch (error) {
    grants.delete(item);
    throw error;
  }
  return item;
}

/**
 * The central adopter skips only this exact fresh item during its original collection call.
 * In particular, a same-owner item, a copied identifier or an expired step cannot defer adoption.
 */
export function deferWorldActorDialogueGrantAdoption(runtime, actor, item) {
  if (!grants.has(item)) return false;
  requireGrant(runtime, actor, item, 'collecting');
  return true;
}

/** Narrow native sub-actions (jar world releases) require this exact fresh collection marker. */
export function assertWorldActorDialogueGrantCollecting(runtime, actor, item) {
  requireGrant(runtime, actor, item, 'collecting');
  return true;
}

/**
 * Keep the native collector (including partial stack writes), then install full item lifetimes
 * only after actual inventory admission. The caller supplies the existing collector/adopter;
 * this helper does not replace their rules or register another inventory capability.
 */
export function collectWorldActorDialogueGrant(runtime, actor, item, direct, collect, adopt) {
  if (typeof collect !== 'function' || typeof adopt !== 'function')
    throw new TypeError('Dialogue grant requires the native collector and adopter');
  const record = requireGrant(runtime, actor, item, 'bound');
  record.phase = 'collecting';
  try {
    let result;
    let failure;
    try {
      result = Reflect.apply(collect, undefined, [item, direct]);
    } catch (error) {
      failure = error;
    } finally {
      record.phase = 'settling';
    }

    // Never make an invalid step's unfinished item usable through a local fallback.
    requireGrant(runtime, actor, item, 'settling');
    const carried = record.inventory.get(record.id) === item;
    grants.delete(item);
    releaseItemContext(item, actor);
    if (carried) {
      try {
        Reflect.apply(adopt, undefined, [item, record.domains]);
      } finally {
        // Plain native rewards (gold, keys, etc.) have no specialized adopter. Keep their owner;
        // an adoption exception must not leave a carried native item with local authority either.
        if (!getItemOwner(item)) bindItemContext(item, actor, record.base);
      }
      record.check();
      if (getItemOwner(item) !== actor) throw new TypeError('Collected dialogue grant changed owner');
      // runActorInventoryOperation catches native exceptions. False after insertion is therefore
      // a partial failure, not permission to put the same instance in both backpack and world.
      if (!result && !failure) failure = new TypeError('Dialogue collection failed after item admission');
    }
    if (failure) throw failure;
    return result;
  } finally {
    // A stale root/step can fail the settling guard. Its ordinary base binding remains inert,
    // but its private fresh-collection authority must never survive for a later adopter call.
    if (grants.get(item) === record) grants.delete(item);
    record.phase = 'retired';
  }
}
