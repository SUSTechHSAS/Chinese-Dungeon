/** Visit sale offers in inventory order, preserving first-match and quote timing. */
export function visitAcquisitionOffers(requirements, inventory, ports) {
  inventory.forEach((item) => {
    const requirement = requirements.find(
      (entry) => item.名称 === entry.名称 && (entry.强化需求 ? item.强化 === true : true),
    );
    if (!requirement) return;

    const price = ports.quote(item, requirement);
    if (price > 0) ports.render(item, price, requirement);
  });
}
