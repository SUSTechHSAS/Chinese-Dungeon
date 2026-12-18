/** Active page is gameplay state. Preserve empty slots and live lookup order within each slot. */
export function getActiveEquipment(actor, displayedPage) {
  return Array.from({ length: actor.equipmentPageSize }, (_, i) =>
    actor.equipment.get((displayedPage ?? actor.equipmentPage) * actor.equipmentPageSize + i + 1),
  );
}
