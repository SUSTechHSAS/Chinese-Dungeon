import { findNearbyPlacement } from '../../world/nearby-placement.js';
import { assertItemOwner } from '../items/ownership.js';

/** Clone and place one item around an explicit actor using caller-owned world policy. */
export function placeItemNearActor(actor, item, canBePickedUp = false, ports) {
  if (!actor || typeof ports?.assertActor !== 'function')
    throw new TypeError('Player item placement requires an explicit actor');
  ports.assertActor(actor);
  assertItemOwner(actor, item);

  const target = findNearbyPlacement({
    getOrigin: () => ports.getOrigin(actor),
    getSize: () => ports.getSize(actor),
    isAvailable: (...args) => ports.isPositionAvailable(actor, ...args),
  });
  if (!target) {
    ports.addNoPositionLog(actor);
    return { x: null, y: null, 新物品: null };
  }

  const placed = ports.cloneItem(actor, item);
  placed.堆叠数量 = 1;
  placed.能否拾起 = canBePickedUp;
  ports.placeItem(actor, placed, target.x, target.y);
  return { x: target.x, y: target.y, 新物品: placed };
}
