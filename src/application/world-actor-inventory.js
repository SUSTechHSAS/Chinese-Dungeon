import { isWorldActor } from './actor-rules.js';
import { sortActorInventory } from './player-items.js';
import { clampEquipmentPage } from '../features/inventory/equipment-page.js';
import { markLocalIlluminationStale } from './lighting.js';

/** These are rules-host operations, never commands for a client-side rendering projection. */
function canManageInventory(runtime, actor) {
  return (
    !runtime.state.network?.联机模式 &&
    isWorldActor(runtime, actor) &&
    actor.attributes.当前生命值 > 0 &&
    !(actor.attributes.允许移动 > 0)
  );
}

export function sortWorldActorInventory(runtime, actor, silent = false) {
  if (!canManageInventory(runtime, actor) || typeof silent !== 'boolean') return { sorted: false };
  const result = sortActorInventory(runtime, actor, silent);
  return { sorted: result !== false && isWorldActor(runtime, actor) };
}

/** The page selects active equipment, so only the host may commit a v2 page change. */
export function switchWorldActorEquipmentPage(runtime, actor, direction) {
  if (!canManageInventory(runtime, actor) || (direction !== -1 && direction !== 1))
    return { switched: false };
  if (
    !Number.isSafeInteger(actor.equipmentPage) ||
    actor.equipmentPage < 0 ||
    !Number.isSafeInteger(actor.inventoryCapacity) ||
    actor.inventoryCapacity < 0 ||
    !Number.isSafeInteger(actor.equipmentPageSize) ||
    actor.equipmentPageSize < 1 ||
    !Number.isSafeInteger(actor.equipmentPageLimit) ||
    actor.equipmentPageLimit < 1
  )
    return { switched: false };
  const switched = clampEquipmentPage({ actor, maxEquipmentPage: actor.equipmentPageLimit }, direction);
  if (switched) markLocalIlluminationStale(runtime);
  return { switched, page: actor.equipmentPage };
}
