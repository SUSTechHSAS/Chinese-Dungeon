/** Quote and present merchant stock in its stored order. */
export function visitMerchantOffers(inventory, ports) {
  inventory.forEach((item) => {
    const price = ports.quote(item);
    ports.render(item, price);
  });
}
