function assertActor(actor, ports) {
  if (!actor || typeof ports.assertActor !== 'function')
    throw new TypeError('First-aid bandage use requires an explicit actor');
  ports.assertActor(actor);
}

/** Keep recovery, status cleanup, consumption, and presentation in one ordered rule. */
export function useFirstAidBandage(actor, item, ports) {
  assertActor(actor, ports);
  if (item.堆叠数量 <= 0) return false;

  const maximumHealth = 100 + (actor.attributes.最大生命值加成 || 0);
  const recovery = item.自定义数据.get('恢复量');
  // 当前生命值 is absolute HP (伤害玩家 subtracts points and caps healing at 100 + bonus); v1535 read
  // it here as a percentage, so with a max-HP bonus heals were scaled wrong and capped at 100
  // (bugfix audit health-absolute-heals).
  const currentHealth = actor.attributes.当前生命值;
  const nextHealth = Math.min(maximumHealth, currentHealth + recovery);

  if (nextHealth > actor.attributes.当前生命值) actor.attributes.当前生命值 = nextHealth;

  const statusesToRemove = [];
  actor.statuses.forEach((status) => {
    if (status.类型 === '中毒' || status.类型 === '火焰') statusesToRemove.push(status);
  });
  statusesToRemove.forEach((status) =>
    ports.removeStatus ? ports.removeStatus(actor, status) : status.移除状态(),
  );

  item.堆叠数量--;
  ports.commitPayment?.(actor, item);
  if (item.堆叠数量 <= 0) ports.destroyItem(actor, item.唯一标识, true);

  ports.notify(actor, '你使用了急救绷带！感觉好多了。', '成功');
  ports.refreshInventory(actor);
  ports.refreshEquipment(actor);
  ports.showHud(actor);
  return true;
}
