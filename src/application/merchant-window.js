import { countInventoryGold } from '../features/inventory/currency.js';
import { openMerchantWindow } from '../features/trading/merchant-window.js';
import { createMerchantWindowView } from '../ui/trading/merchant-window.js';
import { getLocalActor } from './actor-directory.js';
import { requestNetworkShop } from './network-shop-interactions.js';

function createPorts(runtime, requestedActor) {
  const localActor = getLocalActor(runtime);
  const assertLocalActor = (actor) => {
    if (actor !== localActor)
      throw new TypeError('Merchant window only has the current runtime local-player capability');
  };

  return {
    notify(message, level) {
      runtime.rules.notifications.显示通知.call(void 0, message, level);
    },
    adjustMovement(actor, amount) {
      assertLocalActor(actor);
      actor.attributes.允许移动 += amount;
    },
    setCurrentNpc(actor, npc) {
      assertLocalActor(actor);
      runtime.state.game.当前NPC = npc;
    },
    createView(actor) {
      assertLocalActor(actor);
      return createMerchantWindowView({
        getDocument: () => runtime.platform.document,
      });
    },
    countGold(actor) {
      assertLocalActor(actor);
      return countInventoryGold(actor, () => runtime.types.金币);
    },
    bindPurchase(actor, element, item, price) {
      assertLocalActor(actor);
      runtime.dom.on(element, 'click', () => {
        if (requestedActor == null) return runtime.rules.trading.尝试购买.call(void 0, item, price);
        return runtime.rules.trading.尝试购买.call(void 0, item, price, requestedActor);
      });
    },
  };
}

/** Legacy omitted-actor calls use only this runtime's local compatibility actor. */
export function openMerchantWindowWithRuntime(runtime, npc, actor = null) {
  const localActor = getLocalActor(runtime);
  if (actor != null && actor !== localActor)
    throw new TypeError('Merchant window only has the current runtime local-player capability');
  const network = requestNetworkShop(runtime, localActor);
  if (network !== null) return network;
  return openMerchantWindow(localActor, npc, createPorts(runtime, actor));
}
