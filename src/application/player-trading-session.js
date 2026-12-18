import {
  createActorTradingEffects,
  resolveTradingCapabilityProvider,
  tradingSessionCapabilityNames,
} from './player-trading-selectors.js';
import { getLocalActor } from './actor-directory.js';
import { requestNetworkShop } from './network-shop-interactions.js';

/** Open only the merchant session; purchase remains in trading rules. */
export function openMerchantTradingSession(runtime, npc, actor = null) {
  const local = getLocalActor(runtime);
  if (actor == null || actor === local) {
    const network = requestNetworkShop(runtime, local);
    if (network !== null) return network;
    runtime.rules.trading.打开交易窗口.call(void 0, npc, actor ?? local);
    return true;
  }
  const provider = resolveTradingCapabilityProvider(runtime, actor, local);
  if (!provider) {
    runtime.platform?.console?.warn?.(
      `打开交易窗口：拒绝把会话打开给未装配的非本地玩家 ${String(actor?.id)}`,
    );
    return false;
  }
  return createActorTradingEffects(actor, provider, tradingSessionCapabilityNames).openMerchantWindow(npc);
}
