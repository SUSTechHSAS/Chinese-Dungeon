function assertActor(actor, ports) {
  if (actor == null || typeof ports?.assertActor !== 'function')
    throw new TypeError('Tracking-wind missile use requires an explicit actor');
  ports.assertActor(actor);
}

export function useTrackingWindMissile(actor, item, usagePosition, ports) {
  assertActor(actor, ports);

  if (item.堆叠数量 <= 0 || item.自定义数据.get('冷却剩余') > 0) return false;

  const spawn = ports.generation.findPosition(actor, usagePosition);
  if (spawn?.x == null || spawn?.y == null) return;

  // Placement can fail after selection. Prepare everything while the inventory item is live,
  // and spend only once a real projectile has been placed. Safe destruction clears item data.
  const cooldown = ports.equipment.getCooldown?.(actor, item) ?? item.最终冷却回合;
  const projectile = ports.projectiles.create(actor, item);
  if (ports.placement.place(actor, projectile, spawn) === false) return false;
  assertActor(actor, ports);
  item.堆叠数量--;
  item.自定义数据.set('冷却剩余', cooldown);
  if (item.堆叠数量 <= 0) ports.inventory.destroy(actor, item, true);
  ports.equipment.refresh(actor);
  ports.inventory.refresh(actor);

  return true;
}
