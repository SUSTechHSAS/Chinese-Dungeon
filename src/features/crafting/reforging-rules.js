import { roundDurability } from '../items/durability.js';

function requireActor(actor, ports) {
  if (actor == null) throw new TypeError('Reforge operation requires an explicit actor');
  ports.assertActor(actor);
  return actor;
}

export function closeReforgePanel(actor, ports) {
  requireActor(actor, ports);
  const overlay = ports.ui.getOverlay();
  return ports.ui.closeOverlay(overlay, () => {
    ports.ui.clearOverlay();
    ports.ui.clearStation();
    ports.effects.refreshInventory(actor);
    actor.attributes.允许移动--;
    actor.attributes.允许移动 = Math.max(0, actor.attributes.允许移动);
  });
}

export function executeReforge(actor, ports) {
  requireActor(actor, ports);

  if (ports.network.online) {
    const selectedElement = ports.ui.getSelectedRepairableItem();
    if (!selectedElement) {
      ports.effects.notify(actor, '请先选择装备', '错误');
      return;
    }

    const item = selectedElement.__物品实例;
    const itemId = item.唯一标识.toString();
    const slot = item.装备槽位;
    ports.network.send('playerAction', {
      type: 'repairItemAction',
      stationId: ports.network.getStationId(),
      itemId,
      slot,
    });
    ports.closeRepair(actor);
    return;
  }

  const { source: sourceElement, material: materialElement } = ports.ui.getSelectedFusionItems();
  const source = sourceElement?.__物品实例;
  const material = materialElement?.__物品实例;

  if (!source || !material) {
    ports.effects.notify(actor, '需要选择两个有效装备', '错误');
    return;
  }
  if (source === material) {
    ports.effects.notify(actor, '需要选择两个不同装备', '错误');
    return;
  }
  if (source.名称 !== material.名称) {
    ports.effects.notify(actor, '装备名称不一致', '错误');
    return;
  }

  // Saves from older versions can hold armor durability as a string; keep the sum numeric.
  const currentDurability = Number(source.自定义数据.get('耐久'));
  const maximumDurability = source.自定义数据.get('原耐久');
  const availableSpace = maximumDurability - currentDurability;
  const transferable = Math.min(material.自定义数据.get('耐久'), availableSpace);

  if (transferable <= 0) {
    ports.effects.notify(actor, availableSpace <= 0 ? '目标已满耐久' : '材料无可用耐久', '错误');
    return;
  }

  const station = ports.station.getCurrent();
  const cost = station.计算消耗(source, material);
  if (!ports.gold.deduct(actor, cost)) {
    ports.effects.notify(actor, '金币不足！', '错误');
    return false;
  }

  source.自定义数据.set('耐久', roundDurability(currentDurability + transferable));
  ports.inventory.destroy(actor, material.唯一标识, true);

  const remainingDurability = station.自定义数据.get('耐久') - 1;
  station.自定义数据.set('耐久', remainingDurability);
  station.效果描述 = `将同名装备的耐久融合\n剩余耐久：${remainingDurability}/${station.自定义数据.get(
    '最大耐久',
  )}`;

  ports.effects.notify(actor, `消耗 ${cost} 金币成功修复！`, '成功');
  closeReforgePanel(actor, ports);
}
