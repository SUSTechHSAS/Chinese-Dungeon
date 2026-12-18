import { attemptAcquisitionSale } from '../features/trading/acquisition-sale-entry.js';

import { settleActorAcquisitionSale } from './player-trading-settlement.js';
import { getLocalActor } from './actor-directory.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const localActor = getLocalActor(runtime);
  return {
    isOnline: () => runtime.state.network.联机模式,
    sendSale(npc, item) {
      runtime.session.send('playerAction', {
        type: 'sell',
        x: npc.x,
        y: npc.y,
        id: item.唯一标识.toString(),
      });
    },
    getTradeCount: (npc) => npc.自定义数据.get('交易次数'),
    notifyExhausted: () =>
      runtime.rules.notifications.显示通知.call(void 0, '探险家已经不想再收购了。', '警告'),
    notifyCapacity: () =>
      runtime.rules.notifications.显示通知.call(void 0, '背包空间不足，无法完成交易！', '错误'),
    notifyDeparture: () => runtime.rules.notifications.显示通知.call(void 0, '探险家满意地离开了。', '信息'),
    closeWindow: () => runtime.rules.trading.关闭收购窗口.call(void 0),
    settle: (actor, item, price, npc) => settleActorAcquisitionSale(runtime, actor, item, price, npc),
    isLocalActor: (actor) => actor === localActor,
    adjustMovement: (actor, amount) => {
      if (actor !== localActor)
        throw new TypeError(
          'Acquisition sale follow-up only has the current runtime local-player capability',
        );
      actor.attributes.允许移动 += amount;
    },
    reopenWindow: (npc, requestedActor) => {
      if (requestedActor == null) return runtime.rules.trading.打开收购窗口.call(void 0, npc);
      return runtime.rules.trading.打开收购窗口.call(void 0, npc, requestedActor);
    },
    refreshInventory: () => runtime.rules.inventory.更新背包显示.call(void 0),
    refreshEquipment: () => runtime.rules.equipment.更新装备显示.call(void 0),
    notifySaleSuccess(item, price) {
      const notify = runtime.rules.notifications.显示通知;
      return notify.call(void 0, `成功出售 ${item.名称}，获得 ${price} 金币！`, '成功');
    },
  };
}

export function attemptAcquisitionSaleWithRuntime(runtime, item, price, npc, actor = null) {
  const localActor = getLocalActor(runtime);
  if (actor != null && actor !== localActor && runtime.state.network.联机模式)
    throw new TypeError(
      'Acquisition sale network entry only has the current runtime local-player capability',
    );
  if (runtime.session?.protocol?.enabled && runtime.state.network.联机模式) return false;
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return attemptAcquisitionSale(item, price, npc, actor, actor ?? localActor, portsByRuntime.get(runtime));
}
