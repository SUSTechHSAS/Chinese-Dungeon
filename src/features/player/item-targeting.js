/** Only dispatch this actor's current handler. Cancellation policy belongs to the item workflow. */
export function dispatchItemTarget(actor, clientX, clientY) {
  if (actor.itemTargetHandler) {
    actor.itemTargetHandler.call(void 0, clientX, clientY);
    return true;
  }
  return false;
}

/** Preserve the original class-method assignment through both layers of local/owned accessors. */
export function assignItemTargetHandler(container, key, handler) {
  'use strict';
  container[key] = handler;
}
