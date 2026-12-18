import { visitAcquisitionOffers } from './acquisition-offers.js';

/** Open the local actor's explorer-acquisition view while preserving workflow order. */
export function openAcquisitionWindow(actor, npc, ports) {
  if (ports.isBackpackOpen(actor)) ports.toggleBackpack(actor);
  ports.adjustMovement(actor, 1);
  ports.setInteracting(actor, true);
  ports.setCurrentNpc(actor, npc);

  const view = ports.createView();
  view.clearLists();
  view.setGold(ports.countGold(actor));

  const requirements = npc.自定义数据.get('收购需求') || [];
  view.renderRequirements(requirements, (requirement) => ports.requirementColor(requirement));

  visitAcquisitionOffers(requirements, ports.getInventory(actor), {
    quote: (item, requirement) => npc.计算收购价格(item, requirement),
    render: (item, price) =>
      view.renderOffer(item, price, (selectedItem, selectedPrice) =>
        ports.sell(actor, npc, selectedItem, selectedPrice),
      ),
  });

  view.show();
}
