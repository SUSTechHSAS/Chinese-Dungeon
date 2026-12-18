function assertActor(actor, ports) {
  if (!actor || typeof ports?.assertActor !== 'function')
    throw new TypeError('Time compass use requires an explicit actor');
  ports.assertActor(actor);
}

/** Keep the compass's world write, durability settlement, and presentation order intact. */
export function useTimeCompass(actor, item, ports) {
  assertActor(actor, ports);
  if (item.自定义数据.get('耐久') <= 0) {
    ports.notify(actor, '罗盘的能量已经耗尽！', '错误');
    return false;
  }

  if (!ports.spendEnergy(actor, item.自定义数据.get('能量消耗'))) {
    ports.notify(actor, '能量不足！', '错误');
    return false;
  }

  const world = ports.getWorld(actor);
  world.跳过怪物回合剩余次数 += item.自定义数据.get('跳过回合数');
  ports.notify(actor, `怪物凝固了！ (持续 ${item.自定义数据.get('跳过回合数')} 回合)`, '成功');

  item.自定义数据.set('耐久', item.自定义数据.get('耐久') - 1);
  if (item.自定义数据.get('耐久') <= 0) ports.destroyItem(actor, item.唯一标识, true);

  ports.refreshEquipment(actor);
  return true;
}
