// Ephemeral, actor/incoming-item scoped receipts. The native collector records real quantity
// writes before any pickup event, log or HUD callback. No item fields or save markers are added.
const active = new WeakMap();

function current(actor, item) {
  const scope = active.get(actor);
  return scope?.item === item ? scope : null;
}

function credit(scope, quantity) {
  if (
    active.get(scope.actor) !== scope ||
    scope.actor.inventory !== scope.inventory ||
    !Number.isFinite(quantity) ||
    quantity < 0 ||
    scope.received + quantity > scope.initial
  )
    throw new TypeError('Item collection quantity receipt changed');
  scope.received += quantity;
}

/** Recursive merges share one receipt; independently nested incoming items retain their own. */
export function withItemCollectionReceipt(actor, item, collect) {
  if (
    !actor ||
    !item ||
    typeof collect !== 'function' ||
    !Number.isFinite(item.堆叠数量) ||
    item.堆叠数量 < 0
  )
    throw new TypeError('Item collection receipt requires a real incoming quantity');
  const previous = active.get(actor),
    scope = {
      actor,
      item,
      inventory: actor.inventory,
      initial: item.堆叠数量,
      received: 0,
    };
  active.set(actor, scope);
  let result, error;
  try {
    result = collect();
  } catch (failure) {
    error = failure;
  } finally {
    if (previous) active.set(actor, previous);
    else active.delete(actor);
  }
  return { result, received: scope.received, error };
}

/** Observe only the already-selected stack. Never re-enumerate or re-run compatibility. */
export function captureItemMergeReceipt(actor, item, existing) {
  const scope = current(actor, item);
  if (!scope) return null;
  const before = existing.堆叠数量,
    id = existing.唯一标识;
  if (!Number.isFinite(before) || scope.inventory.get(id) !== existing)
    throw new TypeError('Item collection selected stack changed');
  return () => {
    if (scope.inventory.get(id) !== existing) throw new TypeError('Item collection selected stack retired');
    credit(scope, existing.堆叠数量 - before);
  };
}

export function recordItemAdmission(actor, item) {
  const scope = current(actor, item);
  if (!scope) return;
  if (scope.inventory.get(item.唯一标识) !== item)
    throw new TypeError('Item collection admission was not committed');
  credit(scope, item.堆叠数量);
}
