import { getItemOwner } from '../features/items/ownership.js';
import {
  clearPlayerItem,
  equipPlayerItem,
  unequipPlayerItem,
} from '../features/inventory/equipment-state.js';
import { getLocalActor } from './actor-directory.js';

function resolveItemActor(runtime, item) {
  return getItemOwner(item) ?? getLocalActor(runtime);
}

export function equipItemForRuntime(runtime, item) {
  return equipPlayerItem(resolveItemActor(runtime, item), item);
}

export function unequipItemForRuntime(runtime, item) {
  return unequipPlayerItem(resolveItemActor(runtime, item), item);
}

export function clearItemForRuntime(runtime, item) {
  return clearPlayerItem(resolveItemActor(runtime, item), item, {
    getUnequip: (_actor, target) => target.取消装备,
  });
}
