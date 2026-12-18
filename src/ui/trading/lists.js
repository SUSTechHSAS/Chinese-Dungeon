import { escapeText } from '../text.js';

function colorToken(value) {
  return /^#[0-9a-f]{3,8}$/i.test(value) ? value : '#FFF';
}

export function renderTradeCard(element, kind, item) {
  element.className = kind === 'sell' ? '玩家可售条目' : '交易物品条目';
  const color = colorToken(item.color);
  const icon = escapeText(item.icon);
  const name = escapeText(item.name);
  if (kind === 'sell') {
    element.innerHTML = `
			                <span class="物品图标" style="color:${color}">${icon}</span>
			                <span class="物品名称">${name} ${item.quantity > 1 ? `x${item.quantity}` : ''}</span>
			                <span class="出售价格">${item.price} 金币</span>
			            `;
  } else {
    element.innerHTML = `
			<div class="物品头">
			    <span style="color:${color}; font-family: color-emoji">${icon}</span>
			    ${name}${item.quantity > 1 ? ` ×${item.quantity}` : ''}
			    <span class="物品价格">${item.price} 金币</span>
			</div>
			<div class="物品描述">${escapeText(item.description || '神秘物品')}</div>
			        `;
  }
}

/** DOM rows for NPC trading lists; filtering and prices are supplied by trading rules. */
export function renderAcquisitionDemandRows(ports) {
  ports.requirements.forEach((requirement) => {
    const element = ports.document.createElement('div');
    element.className = '收购需求条目';
    const color = ports.requirementColor(requirement);
    element.innerHTML = `
			         <span class="需求图标" style="color:${colorToken(color)}">${escapeText(requirement.图标)}</span>
			         <span class="需求名称">${escapeText(requirement.名称)}${requirement.强化需求 ? ' [强]' : ''} </span>
			         <span class="需求价格">??? 金币</span> <!-- 价格在点击玩家物品时计算 -->
			     `;
    ports.container.appendChild(element);
  });
}

export function renderAcquisitionOfferRow(ports, item, price) {
  const element = ports.document.createElement('div');
  renderTradeCard(element, 'sell', {
    get color() {
      return item.颜色表[item.颜色索引];
    },
    get icon() {
      return item.图标;
    },
    get name() {
      return item.获取名称();
    },
    get quantity() {
      return item.堆叠数量;
    },
    price,
  });
  element.onclick = () => ports.onSell(item, price);
  ports.container.appendChild(element);
}

export function renderMerchantOfferRow(ports, item, price) {
  const element = ports.document.createElement('div');
  renderTradeCard(element, 'buy', {
    get color() {
      return item.颜色表[item.颜色索引];
    },
    get icon() {
      return item.图标;
    },
    get name() {
      return item.获取名称();
    },
    get description() {
      return item.效果描述;
    },
    price,
  });
  ports.onBuy(element, item, price);
  ports.container.appendChild(element);
}
