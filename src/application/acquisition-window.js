import { countInventoryGold } from '../features/inventory/currency.js';
import { openAcquisitionWindow } from '../features/trading/acquisition-window.js';
import { createAcquisitionWindowView } from '../ui/trading/acquisition-window.js';
import { getLocalActor } from './actor-directory.js';
import { requestNetworkShop } from './network-shop-interactions.js';

function createPorts(runtime, requestedActor) {
  const localActor = getLocalActor(runtime);
  const assertLocalActor = (actor) => {
    if (actor !== localActor)
      throw new TypeError('Acquisition window only has the current runtime local-player capability');
  };

  return {
    isBackpackOpen(actor) {
      assertLocalActor(actor);
      return runtime.state.ui.界面可见性.背包;
    },
    toggleBackpack(actor) {
      assertLocalActor(actor);
      return runtime.rules.inventory.切换背包显示.call(void 0);
    },
    adjustMovement(actor, amount) {
      assertLocalActor(actor);
      actor.attributes.允许移动 += amount;
    },
    setInteracting(actor, value) {
      assertLocalActor(actor);
      runtime.state.game.NPC互动中 = value;
    },
    setCurrentNpc(actor, npc) {
      assertLocalActor(actor);
      runtime.state.game.当前NPC = npc;
    },
    createView() {
      return createAcquisitionWindowView({
        getDocument: () => runtime.platform.document,
      });
    },
    countGold(actor) {
      assertLocalActor(actor);
      return countInventoryGold(actor, () => runtime.types.金币);
    },
    requirementColor(requirement) {
      return (
        runtime.state.world.物品池[
          Object.keys(runtime.state.world.物品池).find((key) =>
            runtime.state.world.物品池[key].some((item) => item.类.name === requirement.类名),
          )
        ]?.find((item) => item.类.name === requirement.类名)?.类?.prototype?.颜色表?.[requirement.颜色索引] ??
        '#FFF'
      );
    },
    getInventory(actor) {
      assertLocalActor(actor);
      return actor.inventory;
    },
    sell(actor, npc, item, price) {
      assertLocalActor(actor);
      if (requestedActor == null) return runtime.rules.trading.尝试出售.call(void 0, item, price, npc);
      return runtime.rules.trading.尝试出售.call(void 0, item, price, npc, requestedActor);
    },
  };
}

/** Legacy omitted-actor calls select only this runtime's local compatibility context. */
export function openAcquisitionWindowWithRuntime(runtime, npc, actor = null) {
  const localActor = getLocalActor(runtime);
  if (actor != null && actor !== localActor)
    throw new TypeError('Acquisition window only has the current runtime local-player capability');
  const network = requestNetworkShop(runtime, localActor);
  if (network !== null) return network;
  return openAcquisitionWindow(localActor, npc, createPorts(runtime, actor));
}
