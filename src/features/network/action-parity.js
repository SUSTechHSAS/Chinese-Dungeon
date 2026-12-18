/** Explicit native action extensions; legacy clients keep their original request shape. */
export const AUTO_MOVE_LIMIT_CAPABILITY = 'auto-move-limit-v1';
export const ITEM_USE_MODE_CAPABILITY = 'item-use-mode-v1';
export const MOVE_FEEDBACK_CAPABILITY = 'move-feedback-v1';
export const EQUIPMENT_STATE_CAPABILITY = 'equipment-state-v1';
export const MOVE_ROUTE_ORIGIN_CAPABILITY = 'move-route-origin-v1';
export const PARTY_WALK_THROUGH_CAPABILITY = 'party-walk-through-v1';

// At 100ms per input, four steps can run out before the first reply on a delayed
// connection. Allow more confirmed-later steps without changing the walking cadence.
export const NATIVE_MOVE_WINDOW = 8;
