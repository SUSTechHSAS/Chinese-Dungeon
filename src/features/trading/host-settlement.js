import { assertItemOwner } from '../items/ownership.js';
import { deductInventoryGold } from '../inventory/currency.js';

const amount = (value) => Number.isSafeInteger(value) && value > 0;

/** Shop admission counts only the visible, positive coin stacks payment can actually spend. */
export function shopGoldBalance(actor, Gold) {
  let balance = 0;
  for (const item of actor.inventory.values()) {
    assertItemOwner(actor, item);
    if (!(item instanceof Gold) || item.是否隐藏) continue;
    if (!Number.isSafeInteger(item.堆叠数量) || item.堆叠数量 < 0)
      throw new TypeError('Invalid shop gold stack');
    balance += item.堆叠数量;
    if (!Number.isSafeInteger(balance)) throw new TypeError('Shop gold overflow');
  }
  return balance;
}

function captureInventory(actor) {
  const inventory = actor.inventory;
  const entries = [...inventory].map(([id, item]) => {
    assertItemOwner(actor, item);
    return { id, item, count: item.堆叠数量 };
  });
  return { inventory, entries };
}

/** Restore only this original private graph, never a replacement actor or another owner's items. */
function restorePurchase(actor, snapshot, created, ports) {
  if (!ports.canRestore() || actor.inventory !== snapshot.inventory) return false;
  const previous = new Map(snapshot.entries.map((entry) => [entry.id, entry]));
  for (const [id, item] of actor.inventory) {
    if (previous.has(id) || !created.has(item)) continue;
    assertItemOwner(actor, item);
    actor.inventory.delete(id);
  }
  for (const entry of snapshot.entries) {
    if (!ports.canRestore()) return false;
    const current = actor.inventory.get(entry.id);
    if (current && current !== entry.item) return false;
    if (entry.item.唯一标识 !== entry.id) return false;
    assertItemOwner(actor, entry.item);
    entry.item.堆叠数量 = entry.count;
    if (!current) actor.inventory.set(entry.id, entry.item);
  }
  const extra = [...actor.inventory].filter(([id]) => !previous.has(id));
  actor.inventory.clear();
  for (const { id, item } of snapshot.entries) actor.inventory.set(id, item);
  for (const [id, item] of extra) actor.inventory.set(id, item);
  return true;
}

/** Fund the purchase before native collection; a refused/partial collection restores its inventory receipt. */
export function purchaseHostOffer(actor, offer, ports) {
  if (!amount(offer.price)) return { used: false, code: 'INVALID_PRICE' };
  ports.check();
  if (shopGoldBalance(actor, ports.Gold) < offer.price) return { used: false, code: 'INSUFFICIENT_GOLD' };
  const snapshot = captureInventory(actor),
    created = new Set();
  let item,
    delivered = false;
  try {
    item = ports.clone(offer.item, created);
    ports.check();
    if (!item || item === offer.item || item.唯一标识 === offer.item.唯一标识 || !amount(item.堆叠数量))
      return { used: false, code: 'INVALID_STOCK' };
    created.add(item);
    if (!deductInventoryGold(actor, offer.price, () => ports.Gold, ports.check)) {
      restorePurchase(actor, snapshot, created, ports);
      return { used: false, code: 'INSUFFICIENT_GOLD' };
    }
    ports.check();
    const collected = ports.collect(item);
    ports.check();
    if (!collected) {
      const restored = restorePurchase(actor, snapshot, created, ports);
      return { used: false, code: restored ? 'CAPACITY_OR_COLLECTION' : 'EXPIRED' };
    }
    delivered = true;
    return { used: true, price: offer.price };
  } catch (error) {
    restorePurchase(actor, snapshot, created, ports);
    throw error;
  } finally {
    if (!delivered) ports.discard?.(created);
  }
}

function planSaleGold(actor, item, price, ports) {
  const last = item.堆叠数量 === 1,
    revealed = last ? ports.returnedEquipment(item) : [];
  if (!revealed) return null;
  let visible = 0,
    remaining = price;
  const changes = [];
  for (const entry of actor.inventory.values()) {
    assertItemOwner(actor, entry);
    if (!entry.是否隐藏 && !(last && entry === item)) visible++;
    if (entry.是否隐藏 || !(entry instanceof ports.Gold) || entry === item) continue;
    if (!Number.isSafeInteger(entry.堆叠数量) || entry.堆叠数量 < 0 || !amount(entry.最大堆叠数量))
      throw new TypeError('Invalid shop gold stack');
    const gain = Math.min(remaining, Math.max(0, entry.最大堆叠数量 - entry.堆叠数量));
    if (gain) changes.push({ item: entry, before: entry.堆叠数量, gain });
    remaining -= gain;
  }
  visible += revealed.filter((entry) => entry.是否隐藏).length;
  const maximum = ports.maximumGoldStack;
  if (
    !amount(maximum) ||
    !Number.isSafeInteger(actor.inventoryCapacity) ||
    visible + Math.ceil(remaining / maximum) > actor.inventoryCapacity
  )
    return null;
  const coins = [];
  while (remaining > 0) {
    const count = Math.min(maximum, remaining),
      coin = ports.createGold(count);
    ports.check();
    if (!coin || coin.堆叠数量 !== count || actor.inventory.has(coin.唯一标识))
      throw new TypeError('Invalid new shop gold');
    coins.push(coin);
    remaining -= count;
  }
  return { changes, coins };
}

/** Native item/bundle cleanup precedes a pre-admitted, data-only native-gold credit. */
export function sellHostOffer(actor, offer, ports) {
  const item = offer.item,
    id = item.唯一标识;
  if (!amount(offer.price) || !amount(item.堆叠数量) || actor.inventory.get(id) !== item || item.是否隐藏)
    return { used: false, code: 'INVALID_ITEM' };
  assertItemOwner(actor, item);
  ports.check();
  const plan = planSaleGold(actor, item, offer.price, ports);
  if (!plan) return { used: false, code: 'CAPACITY' };
  ports.check();
  if (item.堆叠数量 > 1) item.堆叠数量 -= 1;
  else {
    ports.destroy(item);
    if (actor.inventory.get(id) === item) return { used: false, code: 'ITEM_BUSY' };
  }
  if (!ports.canRestore()) throw new TypeError('Shop owner changed during item disposal');
  // No collection callbacks after the item has been consumed: the credited objects are native coins.
  for (const change of plan.changes) change.item.堆叠数量 = change.before + change.gain;
  for (const coin of plan.coins) {
    ports.adoptGold(coin);
    actor.inventory.set(coin.唯一标识, coin);
  }
  return { used: true, price: offer.price };
}
