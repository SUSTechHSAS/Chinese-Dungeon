/**
 * Mercenary contract settlement.
 *
 * Placement, summon ownership, cell cleanup and refund are intentionally kept
 * together: they are one world-side strategy and are not interchangeable with
 * gambler rewards or merchant settlement.
 */
export function runMercenaryInteraction(actor, npc, ports) {
  if (!actor || typeof actor !== 'object') throw new TypeError('Mercenary actor is required');
  if (!ports || typeof ports !== 'object') throw new TypeError('Mercenary ports are required');

  const fee = ports.getFee(npc);
  ports.confirm(
    actor,
    `支付 ${fee} 金币雇佣佣兵（跟随3层）？`,
    createMercenarySettlement(actor, npc, ports, fee),
  );
  return true;
}

/** Birth-only continuation construction is pure; payment and placement stay in its later call. */
export function createMercenarySettlement(actor, npc, ports, fee) {
  if (!actor || typeof actor !== 'object') throw new TypeError('Mercenary actor is required');
  if (!ports || typeof ports !== 'object') throw new TypeError('Mercenary ports are required');
  return () => {
    if (ports.deductGold(actor, fee)) {
      const placement = ports.findPlacement(actor, npc.x, npc.y);
      if (placement) {
        const mercenary = ports.createMercenary(actor, {
          x: placement.x,
          y: placement.y,
          主人: actor.position,
          状态: ports.getActiveState(actor),
          强化: npc.强化,
        });
        ports.placeMonster(actor, mercenary, placement.x, placement.y);
        ports.getSummons(actor).push(mercenary);
        ports.notify(actor, '佣兵已加入队伍！', '成功');
        ports.clearContractCell(actor, npc);
        ports.removeContractTimer(actor, npc);
      } else {
        const refund = ports.createGold(actor, fee);
        ports.collect(actor, refund, true);
        ports.notify(actor, '没有空间放置佣兵！金币已退还。', '错误');
      }
    } else {
      ports.notify(actor, '金币不足！', '错误');
    }
  };
}
