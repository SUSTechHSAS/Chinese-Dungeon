/** Coordinate explorer sale admission, actor settlement and local window follow-up. */
export function attemptAcquisitionSale(item, price, npc, actor, selectedActor, ports) {
  if (ports.isOnline()) {
    ports.sendSale(npc, item);
    return;
  }

  if (ports.getTradeCount(npc) <= 0) {
    ports.notifyExhausted();
    ports.closeWindow();
    return;
  }

  const settlement = ports.settle(actor, item, price, npc);
  if (!ports.isLocalActor(selectedActor)) return settlement;
  if (!settlement.success) {
    ports.notifyCapacity();
    return;
  }

  ports.adjustMovement(selectedActor, -1);
  ports.reopenWindow(npc, actor);
  ports.refreshInventory();
  ports.refreshEquipment();
  ports.notifySaleSuccess(item, price);

  if (ports.getTradeCount(npc) <= 0) {
    ports.notifyDeparture();
    ports.closeWindow();
  }
}
