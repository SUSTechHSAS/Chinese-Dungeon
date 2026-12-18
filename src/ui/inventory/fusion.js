/** Render the fusion staging window for an explicit actor. */
export function renderFusionWindow(actor, ports) {
  const window = ports.document.getElementById('融合窗口');
  if (!window) return;
  const view = ports.beginWindowRender?.(),
    current = () => !view || view.current();
  if (!current()) return;

  for (let i = 1; i <= 4; i++) {
    if (!current()) return;
    const slot = ports.document.getElementById(`融合区格子${i}`);
    slot.innerHTML = '';
    if (!current()) return;
    const remove = ports.bindRemove?.(actor, i - 1) ?? (() => ports.remove(actor, i - 1));
    if (!current()) return;
    slot.onclick = () => ports.schedule.call(ports.legacyReceiver, remove, 0);
  }

  for (const [index, item] of ports.fusion.items.entries()) {
    if (!current()) return;
    if (item !== null) {
      const slot = ports.document.getElementById(`融合区格子${index + 1}`);
      const element = item.生成显示元素('融合');
      if (!current()) return;
      element.style.cursor = 'pointer';
      if (item instanceof ports.types.gold) {
        let stack = element.querySelector('.物品堆叠');
        if (!stack) {
          stack = ports.document.createElement('div');
          stack.className = '物品堆叠';
          element.appendChild(stack);
        }
        stack.textContent = `x${ports.fusion.goldQuantities[index]}`;
      } else {
        const stack = element.querySelector('.物品堆叠');
        if (stack) stack.remove();
      }
      if (!current()) return;
      slot.appendChild(element);
    }
  }

  if (!current()) return;
  if (ports.renderAuthorityPreview?.()) {
    view?.complete();
    return;
  }
  const output = ports.document.getElementById('融合输出格子');
  output.innerHTML = '';
  output.onclick = null;
  if (ports.fusion.result) {
    const element = ports.fusion.result.生成显示元素('融合');
    element.style.cursor = 'pointer';
    output.appendChild(element);
    const execute = ports.bindExecute?.(actor) ?? (() => ports.execute(actor));
    output.onclick = () => ports.schedule.call(ports.legacyReceiver, execute, 0);
  }
}

export function clearFusionRecipePreview(ports, clearResult) {
  const output = ports.document.getElementById('融合输出格子');
  output.innerHTML = '';
  clearResult();
  output.onclick = null;
  return output;
}

export function renderFusionRecipePreview({ output, result, presentation, actor, executionPorts, ports }) {
  const element = result.生成显示元素('融合');
  if (presentation?.rustIncrease !== undefined) {
    const note = ports.document.createElement('div');
    note.textContent = `锈蚀度 +${presentation.rustIncrease}`;
    note.style.cssText = 'color: #8B4513; font-size: 0.8em; text-align: center;';
    element.appendChild(note);
  }
  if (presentation?.enchantment !== undefined) {
    const note = ports.document.createElement('div');
    note.textContent = `将被附魔: ${presentation.enchantment} (${presentation.scroll.品质}级)`;
    note.style.color = 'cyan';
    note.style.fontSize = '0.8em';
    note.style.textAlign = 'center';
    element.appendChild(note);
  } else {
    element.style.cursor = 'pointer';
  }
  output.appendChild(element);
  output.onclick = () =>
    ports.schedule.call(ports.legacyReceiver, () => ports.execute(actor, executionPorts), 0);
}
