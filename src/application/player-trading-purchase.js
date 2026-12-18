import {
  createActorTradingEffects,
  resolveTradingCapabilityProvider,
  tradingPurchaseCapabilityNames,
} from './player-trading-selectors.js';
import { countLocalInventoryGold } from './inventory-currency.js';
import { purchaseMerchantItem } from '../features/trading/purchase.js';
import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();

function getLocalPurchasePorts(runtime) {
  if (!localPorts.has(runtime)) {
    localPorts.set(runtime, {
      getBalance: () => countLocalInventoryGold(runtime),
      cloneItem: (_actor, item) => runtime.rules.cloning.克隆物品.call(void 0, item),
      collectItem: (_actor, item, direct) => runtime.rules.inventory.尝试收集物品.call(void 0, item, direct),
      // Preserve the local legacy rule receiver and its established partial-failure behavior.
      deductGold: (_actor, price) => runtime.rules.reforging.扣除金币.call(void 0, price),
    });
  }
  return localPorts.get(runtime);
}

export function purchaseLocalMerchantItem(runtime, item, price, npc, admissionBalance) {
  return purchaseMerchantItem(
    getLocalActor(runtime),
    item,
    price,
    npc,
    getLocalPurchasePorts(runtime),
    admissionBalance,
  );
}

/** Remote purchase is capability-only; no local inventory or global-player fallback is allowed. */
export function purchaseActorMerchantItem(runtime, actor, item, price, npc) {
  const local = getLocalActor(runtime);
  if (actor === local) return purchaseLocalMerchantItem(runtime, item, price, npc);
  const provider = resolveTradingCapabilityProvider(runtime, actor, local);
  if (!provider) return false;
  try {
    return createActorTradingEffects(actor, provider, tradingPurchaseCapabilityNames).purchaseMerchantItem(
      item,
      price,
      npc,
    );
  } catch (error) {
    runtime.platform?.console?.warn?.(
      `购买结算拒绝未装配的 actor capability ${String(actor?.id)}: ${String(error?.message || error)}`,
    );
    return false;
  }
}
