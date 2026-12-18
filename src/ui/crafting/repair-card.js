import { roundDurability } from '../../features/items/durability.js';
import { escapeText } from '../text.js';

export function renderRepairCard(element, item) {
  element.className = '重铸物品';
  element.innerHTML = `
			             ${item.enhanced ? '<div class="重铸台强化标识">★</div>' : ''}
			             <div class="物品图标">${escapeText(item.icon)}</div>
			             <div class="物品名称">${escapeText(item.name)}</div>
			             <div class="重铸台耐久标签">耐久 ${roundDurability(item.durability)}/${roundDurability(item.maximum)}</div>
			         `;
}
