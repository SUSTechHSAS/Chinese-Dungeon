import { assertItemOwner } from '../items/ownership.js';

function checkCurrencyScope(actor, item, check) {
  assertItemOwner(actor, item);
  check?.(item);
  assertItemOwner(actor, item);
}

function inventorySnapshot(actor, check) {
  checkCurrencyScope(actor, undefined, check);
  const inventory = actor.inventory;
  checkCurrencyScope(actor, undefined, check);
  const values = inventory.values;
  checkCurrencyScope(actor, undefined, check);
  const iterable = Reflect.apply(values, inventory, []);
  checkCurrencyScope(actor, undefined, check);
  const items = [...iterable];
  checkCurrencyScope(actor, undefined, check);
  return items;
}

function selectInventoryGold(actor, getGoldType, check, spendable) {
  return inventorySnapshot(actor, check).filter((item) => {
    checkCurrencyScope(actor, item, check);
    const Gold = getGoldType();
    checkCurrencyScope(actor, item, check);
    const isGold = item instanceof Gold;
    checkCurrencyScope(actor, item, check);
    if (!isGold || !spendable) return isGold;
    const hidden = item.是否隐藏;
    checkCurrencyScope(actor, item, check);
    if (hidden) return false;
    const positive = item.堆叠数量 > 0;
    checkCurrencyScope(actor, item, check);
    return positive;
  });
}

function sumInventoryGold(actor, items, check) {
  const total = items.reduce((sum, item) => {
    checkCurrencyScope(actor, item, check);
    const next = sum + item.堆叠数量;
    checkCurrencyScope(actor, item, check);
    return next;
  }, 0);
  checkCurrencyScope(actor, undefined, check);
  return total;
}

/** Weapon arming counts every gold stack, including hidden and non-positive stacks. */
export function countInventoryGold(actor, getGoldType, check) {
  return sumInventoryGold(actor, selectInventoryGold(actor, getGoldType, check, false), check);
}

/**
 * Spend only visible positive stacks, in inventory order. The availability and payment
 * snapshots are independent; getters/callbacks may replace the live inventory or gold type.
 * No amount normalization, UI, rollback or item destruction belongs to this operation.
 */
export function deductInventoryGold(actor, amount, getGoldType, check) {
  const available = sumInventoryGold(actor, selectInventoryGold(actor, getGoldType, check, true), check);
  const insufficient = available < amount;
  checkCurrencyScope(actor, undefined, check);
  if (insufficient) return false;

  const coins = selectInventoryGold(actor, getGoldType, check, true);
  let remaining = amount;
  for (const coin of coins) {
    checkCurrencyScope(actor, coin, check);
    if (remaining === 0) break;
    const taken = Math.min(coin.堆叠数量, remaining);
    checkCurrencyScope(actor, coin, check);
    const next = coin.堆叠数量 - taken;
    checkCurrencyScope(actor, coin, check);
    // This came from a plain legacy function, not a strict class method. Keep a
    // plain assignment so a production IIFE retains the original rejected-set behavior.
    coin.堆叠数量 = next;
    checkCurrencyScope(actor, coin, check);
    remaining -= taken;
    checkCurrencyScope(actor, coin, check);
    const empty = coin.堆叠数量 === 0;
    checkCurrencyScope(actor, coin, check);
    if (empty) {
      const inventory = actor.inventory;
      checkCurrencyScope(actor, coin, check);
      const remove = inventory.delete;
      checkCurrencyScope(actor, coin, check);
      const id = coin.唯一标识;
      checkCurrencyScope(actor, coin, check);
      Reflect.apply(remove, inventory, [id]);
      checkCurrencyScope(actor, coin, check);
    }
  }
  checkCurrencyScope(actor, undefined, check);
  return remaining === 0;
}
