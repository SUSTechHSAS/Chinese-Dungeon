import { validatePetEquipmentSlot, canEquipPetItem } from './equipment.js';

/** Resolve saved slot references only; loading never replays equip/unload effects. */
export function resolvePetEquipment(pet, resolveItem, types) {
  const equipment = {};
  const references = pet.自定义数据.get('装备标识') || {};
  for (const [slot, id] of Object.entries(references)) {
    if (validatePetEquipmentSlot(pet, slot)) continue;
    if (!id) {
      equipment[slot] = null;
      continue;
    }
    const item = resolveItem(id, slot);
    if (item && canEquipPetItem(slot, item, types)) equipment[slot] = item;
  }
  return equipment;
}
