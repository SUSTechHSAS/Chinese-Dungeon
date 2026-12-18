// Execution ownership is not a save field. Copies/restores need an explicit
// binding decision; neither enumerable item data nor a socket ID supplies it.
const contexts = new WeakMap();

function isReference(value) {
  return value !== null && (typeof value === 'object' || typeof value === 'function');
}

/**
 * Bind one instance to one actor and its narrow operation domains. A binding is
 * stable for deferred callbacks. Transfer/rebinding is deliberately not implicit.
 * This does not certify unadapted subclass overrides as actor-safe.
 */
export function bindItemContext(item, actor, domains) {
  if (!isReference(item)) throw new TypeError('Item must be an object');
  if (!isReference(actor) || typeof actor.id !== 'string' || !actor.id.trim()) {
    throw new TypeError('Item owner must be an explicit actor');
  }
  if (!isReference(domains)) throw new TypeError('Item operation domains must be explicit');
  const previous = contexts.get(item);
  if (previous) {
    if (previous.actor !== actor || previous.domains !== domains) {
      throw new TypeError('Item already has an execution context');
    }
    return item;
  }
  contexts.set(item, Object.freeze({ actor, domains }));
  return item;
}

export function getItemOwner(item) {
  return contexts.get(item)?.actor;
}

/** Descriptor-only verification of a native binding; unknown domain accessors are not called. */
export function hasItemContextDomains(item, actor, domains = undefined) {
  const context = contexts.get(item);
  if (!context || context.actor !== actor) return false;
  const actual = Object.getOwnPropertyDescriptors(context.domains);
  if (!Reflect.ownKeys(actual).every((key) => Object.hasOwn(actual[key], 'value'))) return false;
  if (domains === undefined) return true;
  if (!isReference(domains)) return false;
  const expected = Object.getOwnPropertyDescriptors(domains),
    keys = Reflect.ownKeys(expected);
  return (
    Reflect.ownKeys(actual).length === keys.length &&
    keys.every(
      (key) =>
        Object.hasOwn(actual[key] ?? {}, 'value') &&
        Object.hasOwn(expected[key], 'value') &&
        Object.is(actual[key].value, expected[key].value),
    )
  );
}

/** Reject foreign bound instances without inspecting legacy item fields or assigning ownership. */
export function assertItemOwner(actor, item) {
  const context = contexts.get(item);
  if (context && context.actor !== actor) throw new TypeError('Item belongs to another actor');
  return item;
}

/** Invoke an already-selected item method, checking identity at both callback boundaries.
 * Callers still evaluate the method and arguments in their original order.
 */
export function invokeOwnedItem(actor, item, method, args) {
  assertItemOwner(actor, item);
  const result = Reflect.apply(method, item, args);
  assertItemOwner(actor, item);
  return result;
}

/** Only an unbound legacy item may request the caller's local adapter. */
export function resolveItemDomain(item, name, createLocal) {
  const context = contexts.get(item);
  if (!context) return createLocal();
  const ports = context.domains[name];
  if (!isReference(ports)) throw new TypeError(`Missing owned item domain: ${name}`);
  return { actor: context.actor, ports };
}

/**
 * An explicit transfer (application/world-actors.js): an item leaving `actor`'s hands for the floor
 * or another player releases its execution context, so the next holder binds it to their own
 * domains. Releasing someone else's binding does nothing.
 */
export function releaseItemContext(item, actor) {
  if (contexts.get(item)?.actor !== actor) return false;
  contexts.delete(item);
  return true;
}

/** A host transaction replaces one exact execution generation without a released interval.
 * Preparing a lease never changes the instance, its owner, or either inventory. An ordinary
 * unbound item may remain unbound; supported item families supply their recipient domains.
 */
export function prepareItemContextHandoff(item, from, to, domains = undefined) {
  if (
    !isReference(item) ||
    !isReference(from) ||
    !isReference(to) ||
    from === to ||
    typeof from.id !== 'string' ||
    !from.id.trim() ||
    typeof to.id !== 'string' ||
    !to.id.trim()
  )
    return null;
  const previous = contexts.get(item);
  if (previous && previous.actor !== from) return null;
  if (domains === undefined ? previous !== undefined : !isReference(domains)) return null;
  const next = domains === undefined ? undefined : Object.freeze({ actor: to, domains });
  let committed = false;
  const current = () => !committed && contexts.get(item) === previous;
  return Object.freeze({
    current,
    commit() {
      if (!current()) throw new TypeError('Item handoff execution context changed');
      committed = true;
      if (next) contexts.set(item, next);
    },
  });
}

/** New effect sources/clones inherit ownership explicitly, never by field copying. */
export function copyItemContext(source, target) {
  const context = contexts.get(source);
  if (context) bindItemContext(target, context.actor, context.domains);
  return target;
}
