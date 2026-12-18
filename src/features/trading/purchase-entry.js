/**
 * Orchestrate the merchant purchase entry. Settlement itself stays in the
 * purchase feature/application owner; this rule keeps network/session/UI order.
 */
export function attemptMerchantPurchase(item, price, actor, ports) {
  if (ports.isOnline()) {
    const npc = ports.getCurrentNpc();
    const stock = npc.自定义数据.get('库存');
    const index = stock.findIndex((candidate) => candidate === item);
    if (ports.isOnline()) ports.sendPurchase(npc.x, npc.y, index);
    ports.hideWindow();
    ports.adjustMovement(-1);
    ports.setInteracting(false);
    return;
  }

  const npc = ports.getCurrentNpc();
  if (actor != null) {
    const purchase = ports.purchaseActor(actor, item, price, npc);
    return purchase === false ? false : purchase;
  }

  const balance = ports.countGold();
  if (balance < price) {
    ports.notify('金币不足！', '错误');
    return;
  }

  if (item.类型 === 'NPC' && !ports.isNpcEasterEggTriggered()) {
    ports.notify('就是你小子在酒吧里点了一个酒吧!?', '信息', true);
    ports.setNpcEasterEggTriggered(true);
  }

  const purchase = ports.purchaseLocal(item, price, npc, balance);
  if (purchase.reason === 'collection') return;
  if (purchase.reason === 'payment') {
    ports.notify('金币不足！', '错误');
    return;
  }

  ports.refreshInventory();
  ports.notifyPurchaseSuccess(item);
  ports.closeWindow();
}
