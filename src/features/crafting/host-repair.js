import { executeRepair } from './repair.js';
import { deductInventoryGold } from '../inventory/currency.js';
import { assertItemOwner } from '../items/ownership.js';
import { shopGoldBalance } from '../trading/host-settlement.js';

const positive = (value) => Number.isSafeInteger(value) && value > 0;
const text = (value, max = 256) => typeof value === 'string' && value.length > 0 && value.length <= max;

/** Plain host quotes, never executable items or a client-supplied price/slot. */
export function isRepairView(data) {
  if (data?.type !== 'reforge' || !text(data.sessionId)) return false;
  if (data.closed === true) return true;
  return (
    text(data.id) &&
    text(data.title) &&
    Number.isSafeInteger(data.floor) &&
    ['world', 'inventory'].includes(data.location) &&
    (data.location !== 'world' ||
      (Number.isSafeInteger(data.x) && data.x >= 0 && Number.isSafeInteger(data.y) && data.y >= 0)) &&
    positive(data.remaining) &&
    positive(data.maximumUses) &&
    data.remaining <= data.maximumUses &&
    Number.isSafeInteger(data.balance) &&
    data.balance >= 0 &&
    Array.isArray(data.offers) &&
    data.offers.length <= 4096 &&
    data.offers.every(
      (offer) =>
        text(offer?.offerId) &&
        text(offer.itemId) &&
        text(offer.name) &&
        typeof offer.icon === 'string' &&
        offer.icon.length <= 64 &&
        positive(offer.price) &&
        Number.isFinite(offer.durability) &&
        offer.durability >= 0 &&
        Number.isFinite(offer.maximum) &&
        offer.maximum > offer.durability,
    ) &&
    new Set(data.offers.map((offer) => offer.offerId)).size === data.offers.length &&
    new Set(data.offers.map((offer) => offer.itemId)).size === data.offers.length
  );
}

/** Execute the existing repair rule and keep a receipt for its finite data-only mutations. */
export function repairHostItem(actor, station, offer, ports) {
  if (!positive(offer.price)) return { used: false, code: 'INVALID_PRICE' };
  ports.check();
  if (shopGoldBalance(actor, ports.Gold) < offer.price) return { used: false, code: 'INSUFFICIENT_GOLD' };
  const inventory = actor.inventory,
    stationData = station.自定义数据,
    itemData = offer.item.自定义数据;
  const entries = [...inventory],
    coins = entries
      .filter(([, item]) => item instanceof ports.Gold)
      .map(([id, item]) => ({ id, item, count: item.堆叠数量 }));
  const before = {
    uses: stationData.get('耐久'),
    description: station.效果描述,
    durability: itemData.get('耐久'),
  };
  let completed = false;
  const notifications = [];
  const restore = () => {
    if (
      !ports.canRestore() ||
      actor.inventory !== inventory ||
      station.自定义数据 !== stationData ||
      offer.item.自定义数据 !== itemData
    )
      return false;
    for (const { id, item } of coins) {
      assertItemOwner(actor, item);
      if (item.唯一标识 !== id || (inventory.has(id) && inventory.get(id) !== item)) return false;
    }
    const old = new Map(entries),
      extras = [...inventory].filter(([id]) => !old.has(id));
    for (const { item, count } of coins) item.堆叠数量 = count;
    inventory.clear();
    for (const [id, item] of entries) inventory.set(id, item);
    for (const [id, item] of extras) inventory.set(id, item);
    stationData.set('耐久', before.uses);
    station.效果描述 = before.description;
    itemData.set('耐久', before.durability);
    return true;
  };
  try {
    executeRepair(
      actor,
      station,
      { item: offer.item },
      {
        calculateCost: () => {
          ports.check();
          return offer.price;
        },
        isTemporalCompass: () => false,
        deductGold: (_actor, amount) => deductInventoryGold(actor, amount, () => ports.Gold, ports.check),
        notify: (_actor, message, level) => notifications.push({ message, level }),
        closePanel: () => {
          completed = true;
        },
        updateInventory() {},
        updateEquipment() {},
      },
    );
    if (
      !completed ||
      !ports.canRestore() ||
      stationData.get('耐久') !== before.uses - 1 ||
      itemData.get('耐久') !== offer.maximumValue ||
      shopGoldBalance(actor, ports.Gold) !== ports.balance - offer.price
    ) {
      const restored = restore();
      return { used: false, code: restored ? 'REPAIR_FAILED' : 'EXPIRED' };
    }
    return {
      used: true,
      price: offer.price,
      durability: Number(offer.maximumValue),
      remaining: stationData.get('耐久'),
      notifications,
    };
  } catch (error) {
    restore();
    throw error;
  }
}
