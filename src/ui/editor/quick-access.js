function createQuickAccessEntry(ports, instance) {
  const isVirtual = !(instance instanceof ports.types.物品) && !(instance instanceof ports.types.怪物);
  const element = ports.document.createElement('div');
  element.className = '物品条目';
  element.innerHTML = `
                <div class="物品图标" style="color: ${'#FFFFFF'};">${Reflect.apply(ports.effects.getIconHTML(ports.actor), undefined, [instance.图标 || instance.显示图标])}</div>
                <div class="物品名称">${instance.名称 || instance.类型}</div>
            `;
  const icon = element.querySelector('.物品图标');
  icon.style.fontSize = '2.5em';
  if (!isVirtual) {
    if (instance instanceof ports.types.怪物) {
      icon.style.color = instance.颜色 || '#FFFFFF';
      icon.style.textShadow = `0 0 8px ${instance.颜色 || '#FFFFFF'}`;
    } else if (instance.颜色表) {
      icon.style.color = instance.颜色表[instance.颜色索引];
      icon.style.textShadow = `0 0 8px ${instance.颜色表[instance.颜色索引]}`;
    }
  }
  element.onclick = () => {
    Reflect.apply(ports.effects.getSelectEntry(ports.actor), undefined, [instance]);
  };
  return element;
}

export function renderEditorQuickAccess(ports) {
  for (let i = 1; i <= ports.actor.equipmentPageSize; i++) {
    const slot = ports.document.getElementById(`装备槽${i}`);
    if (!slot) continue;
    const instance = ports.recent[i - 1];
    slot.classList.remove('editor-selected-slot');
    if (
      instance &&
      ports.editor.当前选中 &&
      ports.editor.当前选中.名称 === instance.名称 &&
      ports.editor.模式 === '绘制'
    )
      slot.classList.add('editor-selected-slot');
    if (instance) {
      const element = createQuickAccessEntry(ports, instance);
      slot.innerHTML = '';
      slot.appendChild(element);
    } else slot.innerHTML = '';
  }
  Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
}
