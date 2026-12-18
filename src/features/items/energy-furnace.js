import { roundDurability } from './durability.js';
function assertActor(actor, ports) {
  if (!actor || typeof ports?.assertActor !== 'function')
    throw new TypeError('Energy furnace use requires an explicit actor');
  ports.assertActor(actor);
}

/** Keep energy payment, equipment repair and the two display refreshes ordered. */
export function useEnergyFurnace(actor, item, ports) {
  assertActor(actor, ports);
  if (!ports.spendEnergy(actor, item.自定义数据.get('能量消耗'))) {
    ports.notify(actor, '能量不足！', '错误');
    return false;
  }

  let repaired = false;
  ports
    .getActiveEquipment(actor)
    .filter((equipment) => equipment != null)
    .forEach((equipment) => {
      ports.assertEquipment?.(actor, equipment);
      if (equipment.自定义数据?.has('耐久') && equipment.自定义数据?.has('原耐久')) {
        const currentDurability = Number(equipment.自定义数据.get('耐久'));
        const maximumDurability = equipment.自定义数据.get('原耐久');
        if (currentDurability < maximumDurability) {
          const proportionalRepair = Math.ceil(maximumDurability * item.自定义数据.get('修复比例'));
          const repairAmount = Math.max(item.自定义数据.get('固定修复量'), proportionalRepair);
          const nextDurability = Math.min(maximumDurability, roundDurability(currentDurability + repairAmount));
          if (nextDurability > currentDurability) {
            equipment.自定义数据.set('耐久', nextDurability);
            ports.recordRepair?.(actor, equipment, nextDurability);
            repaired = true;
            ports.log(
              actor,
              `${ports.getItemName(actor, equipment)} 被修复了 ${roundDurability(nextDurability - currentDurability)} 点耐久。`,
              '成功',
            );
            ports.assertEquipment?.(actor, equipment);
          }
        }
      }
    });

  if (repaired) {
    ports.notify(actor, `${ports.getItemName(actor, item)} 修复了装备！`, '成功');
    ports.refreshEquipment(actor);
  } else {
    ports.notify(actor, `${ports.getItemName(actor, item)} 发动了，但没有装备需要修复。`, '信息');
  }

  ports.refreshEquipment(actor);
  return true;
}
