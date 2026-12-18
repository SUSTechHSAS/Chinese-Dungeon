/**
 * Gambler reward rule.
 *
 * The NPC remains an entity (type, save identity and receiver), while this
 * module owns the fee, RNG, reward and notification sequence.  Every player
 * operation is supplied through explicit ports so the local compatibility
 * adapter is the only place that knows the legacy runtime globals.
 */
export function runGamblerInteraction(actor, npc, ports) {
  if (!actor || typeof actor !== 'object') throw new TypeError('Gambler actor is required');
  if (!ports || typeof ports !== 'object') throw new TypeError('Gambler ports are required');

  const pending = ports.getPendingPrizeStatus?.(actor, npc) ?? 'none';
  if (pending === 'other') {
    ports.reportPrizeReservation?.(actor, npc);
    return false;
  }
  const fee = ports.getFee(npc);
  ports.confirm(
    actor,
    pending === 'self' ? '领取之前已付费的奖品？（无需再次付费）' : `花费 ${fee} 金币抽奖？`,
    createGamblerSettlement(actor, npc, ports, fee),
  );
  return true;
}

function deliverPrize(actor, npc, ports, item, fee) {
  ports.retainPaidPrize?.(actor, npc, item, fee);
  let collected;
  try {
    // Keep the native collector first: a full bag may still have a legal stack.
    collected = ports.collect(actor, item, true);
  } finally {
    if (!collected) ports.retainPaidPrize?.(actor, npc, item, fee);
  }
  const delivered = collected || ports.placeUncollectedPrize?.(actor, npc, item);
  if (!delivered) {
    ports.notify(actor, '本次奖品已保留在赌徒处。腾出背包或地面空间后再次互动领取，无需再次付费。', '警告');
    return false;
  }
  if (ports.commitPaidPrize) {
    ports.commitPaidPrize(actor, npc, item);
    ports.notify(actor, `恭喜！获得了 ${ports.getItemName(item)}`, '成功');
  } else {
    ports.notify(actor, `恭喜！获得了 ${ports.getItemName(item)}`, '成功');
    ports.setFee(npc, ports.getFee(npc) + 25);
  }
  return true;
}

/** Rebuild only a private continuation. Creating it reads no port and executes no native rule. */
export function createGamblerSettlement(actor, npc, ports, fee) {
  if (!actor || typeof actor !== 'object') throw new TypeError('Gambler actor is required');
  if (!ports || typeof ports !== 'object') throw new TypeError('Gambler ports are required');
  return () => {
    const pending = ports.restorePendingPrize?.(actor, npc);
    if (pending) return deliverPrize(actor, npc, ports, pending, fee);
    if (ports.deductGold(actor, fee)) {
      if (ports.random(actor) < 0.1) {
        const bomb = ports.createBomb(actor, { 强化: true, 倒计时: 1 });
        ports.placeItem(actor, bomb, npc.x, npc.y);
        ports.useBomb(actor, bomb, npc.x, npc.y);
        ports.notify(actor, '你抽到了...炸弹！', '警告');
      } else {
        const { items } = ports.getAvailableDefinitions(actor);
        const candidates = items.filter((definition) => {
          const instance = ports.createItem(actor, definition.类, {});
          return instance.是否正常物品 && definition.最小层 <= ports.getCurrentFloor(actor) + 2;
        });
        if (candidates.length > 0) {
          const selected = candidates[Math.floor(ports.random(actor) * candidates.length)];
          const item = ports.createItem(actor, selected.类, { 强化: ports.random(actor) < 0.2 });
          deliverPrize(actor, npc, ports, item, fee);
        }
      }
    } else {
      ports.notify(actor, '金币不足！', '错误');
    }
  };
}
