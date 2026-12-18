export function selectRepairableItems(actor, capabilities) {
  if (actor == null) throw new TypeError('Repair selection requires an explicit actor');
  return [...capabilities.getInventory(actor).values()].filter(
    (item) =>
      item &&
      (capabilities.isWeapon(actor, item) || capabilities.isArmor(actor, item)) &&
      item.自定义数据.has('耐久') &&
      item.自定义数据.has('原耐久') &&
      item.自定义数据.get('耐久') < item.自定义数据.get('原耐久') &&
      !item.自定义数据.get('不可破坏'),
  );
}

export function executeRepair(actor, station, selection, capabilities) {
  if (actor == null) throw new TypeError('Repair execution requires an explicit actor');
  if (!selection) {
    capabilities.notify(actor, '请先选择一件需要修复的装备！', '错误');
    return;
  }

  const item = selection.item;
  const cost = capabilities.calculateCost(actor, station, item);
  if (capabilities.isTemporalCompass(actor, item)) {
    capabilities.notify(actor, '该物品无法被修复。', '信息');
    return;
  }
  if (!Number.isFinite(cost) || cost < 0) {
    capabilities.notify(actor, '修复费用无效。', '错误');
    return;
  }
  if (cost <= 0) {
    capabilities.notify(actor, '该物品无需修复。', '信息');
    return;
  }

  if (!capabilities.deductGold(actor, cost)) {
    capabilities.notify(actor, `金币不足！需要 ${cost} 金币。`, '错误');
    return;
  }

  const stationData = station.自定义数据;
  const remainingDurability = stationData.get('耐久') - 1;
  stationData.set('耐久', remainingDurability);
  station.效果描述 = `消耗金币，可将一件装备/武器的耐久完全修复。\n剩余使用次数：${remainingDurability}/${stationData.get('最大耐久')}`;

  item.自定义数据.set('耐久', item.自定义数据.get('原耐久'));
  capabilities.notify(actor, `成功修复 ${item.获取名称()}，花费了 ${cost} 金币！`, '成功');
  capabilities.closePanel(actor);
  capabilities.updateInventory(actor);
  capabilities.updateEquipment(actor);
}
