import { equipmentButtonColor } from '../items/equipment-interaction.js';

function watchInventoryScroll(container, effects) {
  if (container._scrollHandlerSet) return;
  container._scrollHandlerSet = true;
  let scrollFrame = 0;
  effects.events.on(
    container,
    'scroll',
    () => {
      if (scrollFrame) return;
      scrollFrame = effects.requestFrame.call(void 0, () => {
        scrollFrame = 0;
        const bounds = container.getBoundingClientRect();
        const children = container.children;
        for (let index = 0; index < children.length; index++) {
          const child = children[index];
          if (!child.classList.contains('物品条目')) continue;
          const rect = child.getBoundingClientRect();
          if (rect.bottom >= bounds.top && rect.top <= bounds.bottom) {
            void child.offsetWidth;
            child.style.willChange = 'transform';
            effects.requestFrame.call(void 0, () => {
              child.style.willChange = 'auto';
            });
          }
        }
      });
    },
    { passive: true },
  );
}

function createTerminalEntry(item, view) {
  const element = view.document.createElement('div');
  element.className = '物品条目';
  element.__物品实例 = item;
  let name = item.获取名称();
  name = name
    .replace(/\[\d+\s*级\]/g, '')
    .replace(/\[强化\]/g, '')
    .trim();
  const stack = item.堆叠数量 > 1 ? `x${item.堆叠数量}` : '';
  const text = view.document.createElement('div');
  text.style.margin = '0';
  text.style.whiteSpace = 'div';
  text.textContent = `> ${name.padEnd(20)} ${stack}`;
  element.appendChild(text);
  const actions = view.document.createElement('div');
  actions.className = '操作链接';
  const equipment = item.已装备 ? '[卸下]' : '[装备]';
  actions.innerHTML = `
                <a href="#" data-action="equip">${equipment}</a>
                <a href="#" data-action="drop">[丢弃]</a>
                <a href="#" data-action="use">[使用]</a>
                <a href="#" data-action="fuse">[融合]</a>
            `;
  element.appendChild(actions);
  const equip = actions.querySelector('a[data-action="equip"]');
  if (equip) equip.dataset.equipmentState = item.已装备 ? 'equipped' : 'unequipped';
  return element;
}

function countVisibleItems(state) {
  return [...state.inventory.values()].reduce((sum, item) => sum + (item.是否隐藏 ? 0 : 1), 0);
}

function renderTerminalInventory(container, view) {
  container.innerHTML = '';
  const items = [...view.state.inventory.values()].filter((item) => !item.是否隐藏);
  items.forEach((item) => {
    const element = createTerminalEntry(item, view);
    container.appendChild(element);
  });
  // The terminal route intentionally requires this element, unlike the graphical route.
  view.document.getElementById('当前容量').textContent = countVisibleItems(view.state);
}

// Only the base renderer delegates all actions to the container. Other renderers can
// capture a specific item in their handlers and must regenerate on replacement.
const baseRows = new WeakMap();

function describeRow(item, view) {
  const renderer = view.state.baseRenderer;
  if (!renderer || item.生成显示元素 !== renderer) return null;
  const settings = view.state.iconSettings;
  return {
    renderer,
    icon: item.显示图标,
    material: item.材质,
    quality: item.品质,
    color: item.颜色表[item.颜色索引],
    badgeColor: item.颜色表[item.品质 - 1],
    editor: view.state.gameState === '地图编辑器',
    text: settings?.文本模式,
    emoji: settings?.emoji风格,
    cdn: settings?.emojiCDN是否可用,
  };
}

function createInventoryEntry(item, description) {
  const element = item.生成显示元素();
  if (description) baseRows.set(element, description);
  return element;
}

function canReuseRow(element, item, description) {
  const previous = baseRows.get(element);
  if (!previous || !description) return false;
  for (const key in previous) if (previous[key] !== description[key]) return false;
  if (element.__物品实例 === item) return true;
  // A visible tooltip can contain attributes which are absent from the row itself.
  return !element.classList.contains('active') && !element.matches(':hover');
}

function refreshInventoryEntry(element, item, view) {
  const stack = element.querySelector('.物品堆叠');
  if (item.堆叠数量 > 1) {
    if (stack) {
      if (stack.textContent !== `x${item.堆叠数量}`) stack.textContent = `x${item.堆叠数量}`;
    } else {
      const next = view.document.createElement('div');
      next.className = '物品堆叠';
      next.textContent = `x${item.堆叠数量}`;
      element.appendChild(next);
    }
  } else if (stack) stack.remove();
  const name = element.querySelector('.物品名称');
  if (name) {
    const label = item.获取名称();
    if (name.textContent !== label) name.textContent = label;
  }
  const equip = element.querySelector('.装备按钮');
  const state = item.已装备 ? 'equipped' : 'unequipped';
  if (equip && equip.dataset.equipmentState !== state) {
    equip.dataset.equipmentState = state;
    equip.style.background = equipmentButtonColor(item.已装备);
  }
}

function replaceInventoryEntry(previous, item, view, description) {
  const next = createInventoryEntry(item, description);
  const hadTooltip = previous.classList.contains('active') || previous.matches(':hover');
  previous.replaceWith(next);
  if (hadTooltip) {
    const tooltip = view.document.getElementById('浮动提示框');
    if (tooltip) tooltip.style.display = 'none';
  }
}

function reconcileInventoryEntries(container, view) {
  const existing = new Map();
  for (const child of container.children) {
    if (child.__物品实例) existing.set(child.__物品实例.唯一标识, child);
  }
  for (const [symbol, item] of view.state.inventory.entries()) {
    if (item.是否隐藏) {
      if (existing.has(symbol)) {
        existing.get(symbol).remove();
        existing.delete(symbol);
      }
      continue;
    }
    const element = existing.get(symbol);
    const description = describeRow(item, view);
    if (element) {
      if (
        canReuseRow(element, item, description) ||
        (!baseRows.has(element) && !description && element.__物品实例 === item)
      ) {
        refreshInventoryEntry(element, item, view);
        element.__物品实例 = item;
      } else replaceInventoryEntry(element, item, view, description);
      existing.delete(symbol);
    } else {
      const next = createInventoryEntry(item, description);
      container.appendChild(next);
    }
  }
  for (const symbol of existing.keys()) existing.get(symbol).remove();
}

/** Local UI projection only: the caller supplies live state, document and scheduling capabilities. */
export function renderInventory(view) {
  const container = view.document.getElementById('背包物品栏');
  watchInventoryScroll(container, view.effects);
  if (view.state.gameState !== '地图编辑器')
    view.document.getElementById('最大容量').textContent = view.state.capacity;
  if (view.state.terminalMode) {
    renderTerminalInventory(container, view);
    return;
  }
  reconcileInventoryEntries(container, view);
  if (view.document.getElementById('当前容量'))
    view.document.getElementById('当前容量').textContent = countVisibleItems(view.state);
}
