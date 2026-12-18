import { roundDurability } from '../../features/items/durability.js';
import { renderRepairCard } from './repair-card.js';

export function openRepairStationPanel(station, getItems, ports) {
  const overlay = ports.getDocument().createElement('div');
  overlay.id = 'repairOverlay';
  overlay.className = '重铸遮罩';

  const dialog = ports.getDocument().createElement('div');
  dialog.id = 'repairWindow';
  dialog.className = '重铸弹窗';
  dialog.innerHTML = `
			     <div class="重铸弹窗-header">
			         <h3>装备修复 (修复台耐久: ${roundDurability(station.自定义数据.get('耐久'))}/${roundDurability(station.自定义数据.get('最大耐久'))})</h3>
			         <button class="关闭按钮" id="closeRepairBtn">×</button>
			     </div>
			     <div id="repairableItemsContainer" class="重铸弹窗-items" style="max-height: 60vh;">
			         <!-- 物品们排排站 -->
			     </div>
			     <div class="交易底部" style="justify-content: space-around; padding-top: 15px; border-top: 1px solid #444;">
			         <span>修复费用: <span id="repairCostDisplay" style="color: var(--yellow); font-weight: bold;">-</span> 金币</span>
			         <button id="executeRepairBtn" class="菜单按钮" style="min-width: 150px;">修复选中装备</button>
			     </div>
			 `;

  overlay.appendChild(dialog);
  ports.getDocument().body.appendChild(overlay);

  const itemList = ports.getDocument().getElementById('repairableItemsContainer');
  const costDisplay = ports.getDocument().getElementById('repairCostDisplay');
  let selectedElement = null;

  itemList.innerHTML = '';
  const items = getItems();
  if (items.length === 0) {
    itemList.innerHTML =
      '<p style="text-align: center; color: #888; padding: 20px;">没有需要修复的装备。</p>';
  } else {
    items.forEach((item) => {
      const element = ports.getDocument().createElement('div');
      renderRepairCard(element, {
        icon: item.图标,
        name: item.名称,
        enhanced: item.强化,
        durability: item.自定义数据.get('耐久'),
        maximum: item.自定义数据.get('原耐久'),
      });
      element.__物品实例 = item;
      element.onclick = () => {
        if (selectedElement) selectedElement.classList.remove('selected');
        element.classList.add('selected');
        selectedElement = element;
        const cost = ports.calculateCost(item);
        costDisplay.textContent = cost;
      };
      itemList.appendChild(element);
    });
  }

  ports.getDocument().getElementById('closeRepairBtn').onclick = ports.getCloseHandler();
  ports.getDocument().getElementById('executeRepairBtn').onclick = () => ports.execute(station);

  overlay.style.display = 'block';
  ports.requestAnimationFrame(() => {
    dialog.style.opacity = 1;
    dialog.style.transform = 'translate(-50%, -50%) scale(1)';
  });

  return overlay;
}

export function getSelectedRepairSelection(getDocument) {
  const element = getDocument().querySelector('#repairableItemsContainer .selected');
  return element ? { item: element.__物品实例 } : null;
}

// A close animation is pending; repeated close clicks must not release the movement hold twice.
const closingRepairOverlays = new WeakSet();

export function closeRepairStationPanel(ports, onClosed) {
  const overlay = ports.getDocument().getElementById('repairOverlay');
  if (!overlay || closingRepairOverlays.has(overlay)) return;
  closingRepairOverlays.add(overlay);

  const dialog = overlay.querySelector('.重铸弹窗');
  if (dialog) {
    dialog.style.opacity = 0;
    dialog.style.transform = 'translate(-50%, -50%) scale(0.9)';
  }

  ports.setTimeout(() => {
    overlay.remove();
    onClosed();
  }, 300);
}
