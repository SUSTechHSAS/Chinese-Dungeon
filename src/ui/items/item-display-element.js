export function createBaseItemDisplayElement(item, purpose, ports) {
  const 元素 = ports.document.createElement('div');
  元素.className = '物品条目';
  元素.setAttribute('data-quality', item.品质);
  元素.__物品实例 = item;
  const getIconHTML = ports.getIconHTML;
  let 物品图标 = getIconHTML(item.显示图标);

  let 材质角标HTML = '';
  const 角标字符 = ports.materialBadgeMap[item.材质];
  if (角标字符 && ports.gameState !== '地图编辑器') {
    const 角标颜色 = item.颜色表[item.品质 - 1] || '#cccccc';
    材质角标HTML = `<div class="材质角标" style="color: ${角标颜色}; text-shadow: 0 0 5px ${角标颜色};">${角标字符}</div>`;
  }

  let innerHTML = `
			            ${材质角标HTML}
			            <div class="物品图标">${物品图标}</div>
			            <div class="物品名称">${purpose === '背包' ? item.获取名称() : item.显示名称}</div>
			            ${item.堆叠数量 > 1 ? `<div class="物品堆叠">x${item.堆叠数量}</div>` : ''}
			        `;

  if (purpose === '背包') {
    元素.classList.add('hover');
    const equipmentBackground = item.已装备 ? '#f44336' : '#FF9800';
    const equipmentIconRule = ports.getIconHTML;
    innerHTML += `
			                <button class="上屏按钮">↑</button>
			                <button class="丢弃按钮">↓</button>
			                <button class="使用按钮">⚡</button>
			                <button class="装备按钮" style="background: ${equipmentBackground};">${equipmentIconRule('装备按钮')}</button>
			            `;
  }

  元素.innerHTML = innerHTML;
  const equipmentButton = purpose === '背包' && 元素.querySelector('.装备按钮');
  if (equipmentButton) equipmentButton.dataset.equipmentState = item.已装备 ? 'equipped' : 'unequipped';

  const 图标元素 = 元素.querySelector('.物品图标');
  图标元素.style.color = item.颜色表[item.颜色索引] || '#FFFFFF';
  图标元素.style.textShadow = `0 0 8px ${item.颜色表[item.颜色索引] || '#FFFFFF'}`;

  if (
    !ports.gameSettings.文本模式 &&
    ports.gameSettings.emoji风格 !== 'local' &&
    ports.gameSettings.emojiCDN是否可用 &&
    item.显示图标 !== 物品图标
  ) {
    const img = 图标元素.querySelector('img');
    if (img) {
      img.style.filter = `drop-shadow(0 2px 4px rgba(0, 0, 0, 0.5)) drop-shadow(0 0 8px ${item.颜色表[item.颜色索引] || '#FFFFFF'})`;
    }
  }
  图标元素.style.fontSize = '2.5em';

  if (purpose === '装备') {
    元素.style.transform = 'scale(0.65)';
    元素.style.margin = '-5px 0';
  }

  return 元素;
}

/** Keep the legacy refresh entry in the UI owner; it is only a projection of an existing node. */
export function refreshBaseItemDisplayElement(item) {
  item.显示元素.innerHTML = `
			< div class="物品图标" > ${item.图标}</div >
			<div class="物品名称">${item.获取名称()}</div>
			                                                            ${
                                                                    item.堆叠数量 > 1
                                                                      ? `<div class="物品堆叠">x${item.堆叠数量}</div>`
                                                                      : ''
                                                                  }
		        `;
}
