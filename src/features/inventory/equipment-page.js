/**
 * features/inventory/equipment-page
 * Equipment page arithmetic. The page is gameplay state on the actor; the network request,
 * redraw and slide animation stay with the caller.
 */

function lastEquipmentPage(capacity, limit, size) {
  return Math.min(limit - 1, Math.max(0, Math.ceil(capacity / size) - 1));
}

export function nextEquipmentPage(actor, page, direction) {
  const last = lastEquipmentPage(actor.inventoryCapacity, actor.equipmentPageLimit, actor.equipmentPageSize);
  return Math.max(0, Math.min(page + direction, last));
}

/** The reachable page is bounded by both the capacity and the configured maximum page. */
export function clampEquipmentPage(ports, direction) {
  const actor = ports.actor;
  const previous = actor.equipmentPage;
  actor.equipmentPage += direction;
  const maxSlot = actor.inventoryCapacity;
  const effectivePage = lastEquipmentPage(maxSlot, ports.maxEquipmentPage, actor.equipmentPageSize);
  actor.equipmentPage = Math.max(0, Math.min(actor.equipmentPage, effectivePage));
  return actor.equipmentPage !== previous;
}

/**
 * Equipped scrolls toggle their own activation. The flash class and notifications are the
 * caller's, but the membership writes and the unload/use order belong here.
 */
export function toggleEquippedScroll(ports, item, view) {
  if (ports.actor.activeScrolls.has(item)) {
    ports.actor.activeScrolls.delete(item);
    item.卸下();
    view.unflash();
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['已禁用卷轴', '成功']);
  } else {
    ports.actor.activeScrolls.add(item);
    if (item.使用()) {
      Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['已启用卷轴', '成功']);
      view.flash();
    } else {
      ports.actor.activeScrolls.delete(item);
    }
    Reflect.apply(ports.effects.getUpdateEquipment(ports.actor), undefined, []);
  }
}
