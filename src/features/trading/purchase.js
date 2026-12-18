/**
 * Merchant purchase settlement.  This is deliberately separate from explorer
 * acquisition: buying keeps the legacy collect-before-payment order and may
 * leave a collected item behind when payment later fails.
 */
export function purchaseMerchantItem(actor, item, price, npc, ports, admissionBalance = undefined) {
  if (!actor || typeof actor !== 'object') throw new TypeError('Trading purchase actor is required');
  if (!ports || typeof ports !== 'object') throw new TypeError('Trading purchase ports are required');

  if (admissionBalance === undefined && ports.getBalance(actor) < price)
    return { success: false, reason: 'insufficient' };
  const cloned = ports.cloneItem(actor, item);
  if (!ports.collectItem(actor, cloned, true)) return { success: false, reason: 'collection', item: cloned };
  if (!ports.deductGold(actor, price)) return { success: false, reason: 'payment', item: cloned };

  // Select the setter receiver before evaluating the live getter expression. This
  // preserves the legacy Map replacement window and its partial-write behavior.
  const dataForSet = npc.自定义数据;
  const setTrades = dataForSet.set;
  const dataForGet = npc.自定义数据;
  const getTrades = dataForGet.get;
  const nextRefreshCount = Reflect.apply(getTrades, dataForGet, ['刷新次数']) - 1;
  Reflect.apply(setTrades, dataForSet, ['刷新次数', nextRefreshCount]);
  return { success: true, item: cloned };
}
