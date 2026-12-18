import {
  createEditorPaletteSections,
  materializeEditorPaletteEntry,
} from '../../features/editor/palette-catalog.js';
import { installEditorPaletteInteractions } from './palette-interactions.js';

function createPalettePreview(ports, instance, isVirtual) {
  let element;
  if (isVirtual || instance instanceof ports.types.怪物) {
    element = ports.document.createElement('div');
    element.className = '物品条目 hover';
    element.innerHTML = `
			        <div class="物品图标" style="font-size: 2em; color: ${instance.颜色 || '#FFFFFF'};">${Reflect.apply(ports.effects.getIconHTML(ports.actor), undefined, [isVirtual ? instance.图标 || instance.显示图标 : instance.图标])}</div>
			        <div class="物品名称">${isVirtual ? instance.名称 || instance.获取名称() : instance.类型}</div>
			    `;
  } else if (instance && typeof instance?.生成显示元素 === 'function') {
    element = instance?.生成显示元素();
    element
      ?.querySelectorAll('.装备按钮, .丢弃按钮, .使用按钮, .上屏按钮')
      ?.forEach((button) => button?.remove());
  }
  return element;
}

function appendPaletteEntry(ports, container, definition, section, names) {
  const entry = materializeEditorPaletteEntry(ports, definition, section, names);
  if (!entry) return;
  const { instance, isVirtual } = entry;
  const element = createPalettePreview(ports, instance, isVirtual);
  if (!element) return;
  element.onclick = (event) => {
    event.stopPropagation();
    Reflect.apply(ports.effects.getSelectEntry(ports.actor), undefined, [instance]);
    ports.document
      .querySelectorAll('#背包物品栏 .物品条目')
      .forEach((item) => item.classList.remove('active'));
    element.classList.add('active');
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
      `已选中: ${instance.名称 || instance.类型}`,
      '信息',
    ]);
  };
  container.appendChild(element);
}

export function fillEditorPalette(ports) {
  const container = ports.document.getElementById('背包物品栏');
  // Keep the original lookup in order; callers may observe or replace the document during it.
  ports.document.querySelector('.背包弹窗');
  const search = ports.document.getElementById('背包搜索栏');
  const input = ports.document.getElementById('背包搜索输入');
  if (search) search.style.display = 'block';
  if (input) input.value = '';
  container.innerHTML = '';
  ports.actor.inventory.clear();
  installEditorPaletteInteractions(ports, container, input);
  const sections = createEditorPaletteSections(ports);
  Object.keys(sections).forEach((section) => {
    const heading = ports.document.createElement('h4');
    heading.textContent = section;
    heading.style.cssText =
      'width: 100%; text-align: center; color: #4caf50; border-bottom: 1px solid #4caf50; margin: 10px 0; padding-bottom: 5px;';
    container.appendChild(heading);
    const names = new Set();
    sections[section].forEach((definition) =>
      appendPaletteEntry(ports, container, definition, section, names),
    );
  });
}
