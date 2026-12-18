/** Shared resource rules for the energy seed and the energy grass it creates. */
export function useAbsorbingEnergySeed(actor, item, ports) {
  ports.assertActor(actor);
  if (item.堆叠数量 <= 0) return false;

  const currentEnergy = actor.attributes.当前能量值;
  if (currentEnergy <= 0) {
    ports.notify(actor, '没有能量可以吸取！', '错误');
    return false;
  }

  const energyGrass = ports.createEnergyGrass(actor);
  const inventory = actor.inventory;
  if (
    [...inventory.values()].reduce((sum, entry) => sum + (entry.是否隐藏 ? 0 : 1), 0) >=
      actor.inventoryCapacity &&
    ![...inventory.values()].find((entry) => entry.可堆叠于(energyGrass))
  ) {
    ports.notify(actor, '背包已满，无法生成能量草！', '错误');
    return false;
  }

  const absorbedEnergy = Math.min(50, currentEnergy);
  if (!ports.spendEnergy(actor, absorbedEnergy)) {
    ports.notify(actor, '未知错误，无法吸取能量。', '错误');
    return false;
  }

  if (ports.collectItem(actor, energyGrass, true)) {
    item.堆叠数量--;
    ports.commitConsumption?.(actor, item);
    ports.notify(actor, `成功吸取 ${absorbedEnergy.toFixed(0)} 点能量，获得了能量草！`, '成功');
    return true;
  }

  // Refund the absorbed energy. v1535 read an undeclared 当前能量百分比 global here (a ReferenceError
  // in the page; undefined energy after migration).
  actor.attributes.当前能量值 = currentEnergy;
  ports.commitRefund?.(actor, item);
  ports.notify(actor, '背包空间不足，无法获得能量草！', '错误');
  return false;
}

export function useEnergyGrass(actor, item, ports) {
  ports.assertActor(actor);
  if (item.堆叠数量 <= 0) return false;

  actor.attributes.当前能量值 = Math.min(
    100,
    actor.attributes.当前能量值 + (50 / ports.getInitialEnergy(actor)) * 100,
  );
  ports.commitRecovery?.(actor, item);

  item.堆叠数量--;
  ports.commitConsumption?.(actor, item);
  if (item.堆叠数量 <= 0) ports.destroyItem(actor, item.唯一标识, true);

  ports.notify(actor, '你感到了能量的充盈！', '成功');
  ports.refreshInventory(actor);
  ports.refreshEquipment(actor);
  return true;
}
