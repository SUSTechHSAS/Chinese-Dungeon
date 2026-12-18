import { selectSeedSearchItems } from '../../features/seed-search/item-selection.js';

export function fillSeedSearchItemList(document, allItems) {
  const selectElement = document.getElementById('sifter-item-select');
  selectElement.innerHTML = '';

  const sortedItems = selectSeedSearchItems(allItems);
  sortedItems.forEach(([name, itemDef]) => {
    const option = document.createElement('option');
    const minLevel = itemDef.最小层;

    option.value = name;

    option.textContent = `${name} (层数 ≥ ${minLevel})`;
    selectElement.appendChild(option);
  });
}
