import {
  createActorTradingEffects,
  resolveTradingCapabilityProvider,
  tradingSettlementCapabilityNames,
} from './player-trading-selectors.js';
import { settleAcquisitionSale } from '../features/trading/settlement.js';
import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();

function getLocalSettlementPorts(runtime) {
  if (!localPorts.has(runtime)) {
    localPorts.set(runtime, {
      getInventory: (actor) => actor.inventory,
      isGold: (_actor, item) => item instanceof runtime.types.金币,
      getMaxStack: () => runtime.data.最大堆叠数,
      createGold: (_actor, price) => new runtime.types.金币({ 数量: price }),
      collectItem: (actor, item, direct) => {
        const local = getLocalActor(runtime);
        if (actor !== local) throw new TypeError('Local trading adapter received a foreign actor');
        // This is the local compatibility seam. The actor is checked before the
        // legacy rule is invoked; remote actors must provide their own capability.
        return runtime.rules.inventory.尝试收集物品.call(void 0, item, direct);
      },
    });
  }
  return localPorts.get(runtime);
}

export function settleLocalAcquisitionSale(runtime, item, price, npc) {
  const actor = getLocalActor(runtime);
  return settleAcquisitionSale(actor, item, price, npc, getLocalSettlementPorts(runtime));
}

/** Resolve settlement for an explicit actor; non-local actors never use local inventory ports. */
export function settleActorAcquisitionSale(runtime, actor, item, price, npc) {
  const local = getLocalActor(runtime);
  // The no-actor form is retained only for legacy local controller callers.
  if (actor == null) return settleLocalAcquisitionSale(runtime, item, price, npc);
  if (actor === local) return settleLocalAcquisitionSale(runtime, item, price, npc);
  const provider = resolveTradingCapabilityProvider(runtime, actor, local);
  if (!provider) return false;
  try {
    return createActorTradingEffects(actor, provider, tradingSettlementCapabilityNames).settleAcquisitionSale(
      item,
      price,
      npc,
    );
  } catch (error) {
    runtime.platform?.console?.warn?.(
      `收购结算拒绝未装配的 actor capability ${String(actor?.id)}: ${String(error?.message || error)}`,
    );
    return false;
  }
}
