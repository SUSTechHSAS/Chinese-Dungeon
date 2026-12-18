import { renderAcquisitionDemandRows, renderAcquisitionOfferRow } from './lists.js';

/** Capture this window's nodes in source order, while keeping later document reads live. */
export function createAcquisitionWindowView(ports) {
  const document = ports.getDocument();
  const window = document.getElementById('收购窗口');
  const requirements = document.getElementById('收购需求列表');
  const offers = document.getElementById('玩家可售列表');
  const gold = document.getElementById('收购窗口金币');

  return {
    clearLists() {
      requirements.innerHTML = '';
      offers.innerHTML = '';
    },
    setGold(value) {
      gold.textContent = value;
    },
    renderRequirements(values, requirementColor) {
      renderAcquisitionDemandRows({
        document: ports.getDocument(),
        container: requirements,
        requirements: values,
        requirementColor,
      });
    },
    renderOffer(item, price, onSell) {
      renderAcquisitionOfferRow(
        {
          document: ports.getDocument(),
          container: offers,
          onSell,
        },
        item,
        price,
      );
    },
    show() {
      window.style.display = 'flex';
    },
  };
}
