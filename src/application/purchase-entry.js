import { attemptMerchantPurchase } from '../features/trading/purchase-entry.js';
import { countLocalInventoryGold } from './inventory-currency.js';

import { purchaseActorMerchantItem, purchaseLocalMerchantItem } from './player-trading-purchase.js';
import { hideMerchantWindow } from '../ui/trading/window.js';
import { getLocalActor } from './actor-directory.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const localActor = getLocalActor(runtime);
  const assertLocalActor = (actor) => {
    if (actor !== localActor)
      throw new TypeError('Merchant purchase only has the current runtime local-player capability');
  };
  return {
    isOnline: () => runtime.state.network.联机模式,
    getCurrentNpc: () => runtime.state.game.当前NPC,
    sendPurchase: (x, y, index) => runtime.session.send('playerAction', { type: 'buy', x, y, index }),
    hideWindow: () => {
      hideMerchantWindow(runtime.platform.document);
    },
    adjustMovement: (amount) => {
      assertLocalActor(localActor);
      localActor.attributes.允许移动 += amount;
    },
    setInteracting: (value) => {
      runtime.state.game.NPC互动中 = value;
    },
    purchaseActor: (actor, item, price, npc) => {
      return purchaseActorMerchantItem(runtime, actor, item, price, npc);
    },
    countGold: () => countLocalInventoryGold(runtime),
    isNpcEasterEggTriggered: () => runtime.state.game.彩蛋2触发,
    setNpcEasterEggTriggered: (value) => {
      runtime.state.game.彩蛋2触发 = value;
    },
    purchaseLocal: (item, price, npc, balance) =>
      purchaseLocalMerchantItem(runtime, item, price, npc, balance),
    refreshInventory: () => runtime.rules.inventory.更新背包显示.call(void 0),
    notify: (message, level, important) => {
      if (important === undefined) return runtime.rules.notifications.显示通知.call(void 0, message, level);
      return runtime.rules.notifications.显示通知.call(void 0, message, level, important);
    },
    notifyPurchaseSuccess: (item) => {
      const notify = runtime.rules.notifications.显示通知;
      return notify.call(void 0, `购买 ${item.名称} 成功！`, '成功');
    },
    closeWindow: () => runtime.rules.trading.关闭交易窗口.call(void 0),
  };
}

export function attemptMerchantPurchaseWithRuntime(runtime, item, price, actor = null) {
  const localActor = getLocalActor(runtime);
  if (actor != null && actor !== localActor && runtime.state.network.联机模式)
    throw new TypeError('Merchant purchase only has the current runtime local-player capability');
  if (runtime.session?.protocol?.enabled && runtime.state.network.联机模式) return false;
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return attemptMerchantPurchase(item, price, actor, portsByRuntime.get(runtime));
}
