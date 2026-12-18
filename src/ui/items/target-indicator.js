// Targeting is local UI state. A private snapshot can replace the equipped item object
// while the player is aiming, so keep the stable slot element and compare item IDs.
const handlers = new WeakMap();
const placements = new WeakMap();
const bars = new WeakMap();

export function markTargetHandler(handler, item) {
  handlers.set(handler, item);
  return handler;
}

export function markPlacement(actor, id) {
  if (id == null) placements.delete(actor);
  else placements.set(actor, id);
  refreshTargetIndicator(actor);
}

function display(actor, slot, item) {
  const id = item?.唯一标识;
  const placement = placements.get(actor);
  const selected = id != null &&
    (handlers.get(actor.itemTargetHandler)?.唯一标识 === id ||
      (placement != null && actor.isPlacingObstacle &&
        (id === placement || (typeof placement === 'string' && String(id) === placement))));
  slot.classList.toggle('待选目标', selected);
}

export function refreshTargetIndicator(actor) {
  const bar = bars.get(actor);
  if (bar) for (const [slot, item] of bar) display(actor, slot, item);
}

export function bindTargetSlot(actor, slot, item) {
  if (!slot.classList.toggle) return;
  if (!bars.has(actor)) bars.set(actor, new Map());
  bars.get(actor).set(slot, item);
  display(actor, slot, item);
}
