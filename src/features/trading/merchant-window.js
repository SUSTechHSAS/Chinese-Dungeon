import { visitMerchantOffers } from './merchant-offers.js';

/** Open the local merchant view while preserving the original gate and DOM/effect order. */
export function openMerchantWindow(actor, npc, ports) {
  if (npc.自定义数据.get('刷新次数') === 0) {
    ports.notify('货物已告罄', '信息');
    return;
  }

  ports.adjustMovement(actor, 1);
  ports.setCurrentNpc(actor, npc);
  const view = ports.createView(actor);
  view.setRefreshCount(() => npc.自定义数据.get('刷新次数'));
  view.setGold(() => ports.countGold(actor));
  view.clearStock();

  visitMerchantOffers(npc.自定义数据.get('库存'), {
    quote: (item) => npc.获取价格(item, actor),
    render: (item, price) =>
      view.renderOffer(item, price, (element, selectedItem, selectedPrice) =>
        ports.bindPurchase(actor, element, selectedItem, selectedPrice),
      ),
  });

  view.show();
}
