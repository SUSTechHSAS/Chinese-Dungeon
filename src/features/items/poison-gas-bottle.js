function requireActor(actor, ports) {
  if (!actor || typeof ports.assertActor !== 'function')
    throw new TypeError('Poison gas bottle use requires an explicit actor');
  ports.assertActor(actor);
}

/** Place the bottle's 3x3 cloud in the frozen row/column order. */
export function usePoisonGasBottle(actor, item, ports) {
  requireActor(actor, ports);
  if (item.堆叠数量 <= 0) return false;

  let placedCount = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const targetX = actor.position.x + dx;
      const targetY = actor.position.y + dy;
      if (ports.placement.isAvailable(targetX, targetY, false)) {
        const gas = ports.createGas(actor, { 强化: item.强化 });
        if (ports.placement.placeItem(gas, targetX, targetY)) {
          ports.world.timers.push(gas);
          placedCount++;
        }
      }
    }
  }

  if (placedCount > 0) {
    item.堆叠数量--;
    ports.inventory.commitPayment?.(actor, item);
    if (item.堆叠数量 <= 0) ports.inventory.destroyItem(actor, item.唯一标识, true);
    ports.notifications.notify(actor, '释放了毒气云！', '成功');
    ports.inventory.refresh(actor);
    ports.equipment.refresh(actor);
    ports.render();
    return true;
  }

  ports.notifications.notify(actor, '周围没有空间释放毒气！', '错误');
  return false;
}
