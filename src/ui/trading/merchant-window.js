import { renderMerchantOfferRow } from './lists.js';

/** Keep the merchant window node captured while preserving lazy RHS reads and live document access. */
export function createMerchantWindowView(ports) {
  const window = ports.getDocument().getElementById('交易窗口');
  let stockContainer;

  return {
    setRefreshCount(readValue) {
      const target = window.querySelector('#交易次数');
      target.textContent = readValue();
    },
    setGold(readValue) {
      const target = window.querySelector('#当前金币');
      target.textContent = readValue();
    },
    clearStock() {
      stockContainer = window.querySelector('.库存列表');
      stockContainer.innerHTML = '';
    },
    renderOffer(item, price, onBuy) {
      renderMerchantOfferRow(
        {
          document: ports.getDocument(),
          container: stockContainer,
          onBuy,
        },
        item,
        price,
      );
    },
    show() {
      window.style.display = 'block';
      window.classList.remove('关闭中');
      ports.getDocument().body.appendChild(window);
    },
  };
}
