import { roundDurability } from '../../features/items/durability.js';
import {
  createPetSlot,
  equippedClasses,
  choiceClasses,
  petEquipmentIdentity,
  renderPetInfo,
  renderPetSkill,
} from '../pets/panels.js';

export const NETWORK_PET_PAGE_SIZE = 8;

function element(document, parent, tag, text) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  parent.appendChild(node);
  return node;
}

function button(document, parent, label, action) {
  const node = element(document, parent, 'button', label);
  node.className = '通用按钮';
  node.addEventListener('click', action);
  return node;
}

function disableButton(node, disabled) {
  node.disabled = disabled;
}

function pagedSection(
  document,
  parent,
  title,
  sectionName,
  readItems,
  state,
  pageKey,
  current,
  { renderItem, onPageChange = () => {}, onRender = () => {} },
) {
  const section = element(document, parent, 'div');
  section.className = 'network-pet-section';
  section.dataset.section = sectionName;
  const heading = element(document, section, 'h4', title);
  const list = element(document, section, 'div');
  list.className = 'network-pet-page';
  const navigation = element(document, section, 'div');
  navigation.className = 'network-pet-pager';

  const previous = button(document, navigation, '上一页', () => change(-1));
  previous.setAttribute('aria-label', `${title}上一页`);
  previous.dataset.action = 'previous-page';
  const status = element(document, navigation, 'span');
  status.className = 'network-pet-page-label';
  status.setAttribute('aria-live', 'polite');
  const next = button(document, navigation, '下一页', () => change(1));
  next.setAttribute('aria-label', `${title}下一页`);
  next.dataset.action = 'next-page';
  const render = () => {
    const items = readItems(),
      pages = Math.max(1, Math.ceil(items.length / NETWORK_PET_PAGE_SIZE));
    const requested = Number.isSafeInteger(state[pageKey]) ? state[pageKey] : 0;
    const page = Math.max(0, Math.min(pages - 1, requested));
    state[pageKey] = page;
    list.replaceChildren();
    const visible = items.slice(page * NETWORK_PET_PAGE_SIZE, (page + 1) * NETWORK_PET_PAGE_SIZE);
    for (const item of visible) renderItem(list, item);
    navigation.hidden = pages === 1;
    status.textContent = `${page + 1} / ${pages} 页 · 共 ${items.length} 项`;
    disableButton(previous, page === 0);
    disableButton(next, page + 1 === pages);
    onRender(visible, list);
  };
  const change = (difference) => {
    if (!current()) return;
    state[pageKey] += difference;
    onPageChange();
    render();
  };
  return { section, heading, list, render };
}

function identity(document, item, classes) {
  const { row, icon, name } = petEquipmentIdentity(
    (tag) => document.createElement(tag),
    classes,
    item,
    () => item.name,
  );
  row.append(icon, name);
  if (item.durability != null) element(document, row, 'small', `耐久 ${roundDurability(item.durability)}`);
  return row;
}

function equipmentRow(document, parent, target, candidates, submit, choose, current) {
  const row = createPetSlot((tag) => document.createElement(tag), target.slot);
  row.classList.add('network-pet-equipment-row');
  row.dataset.slot = target.slot;
  parent.appendChild(row);
  if (target.id) {
    row.appendChild(identity(document, target, equippedClasses));
    const remove = button(document, row, '卸下', () => {
      if (current()) submit({ command: 'unequip', slot: target.slot });
    });
    remove.dataset.action = 'unequip';
    remove.setAttribute('aria-label', `卸下${target.slot}`);
  }
  const select = button(document, row, target.id ? '更换' : '选择装备', () => {
    if (current()) choose(target, select);
  });
  select.dataset.action = 'choose-equipment';
  select.setAttribute('aria-label', `选择${target.slot}`);
  select.disabled = !candidates(target).length;
  if (target.id && select.disabled) select.hidden = true;
  else if (select.disabled) select.textContent = '暂无可用装备';
}

function equipmentPanel(document, content, data, state, submit, current) {
  const groups = { 武器: [], 防具: [], 饰品: [] };
  for (const item of data.equipment) groups[item.type]?.push(item);
  const candidates = (target) => groups[target.slot.startsWith('饰品') ? '饰品' : target.slot] ?? [];
  const slots = pagedSection(
    document,
    content,
    '装备与饰品',
    'slots',
    () => data.slots,
    state,
    'slotPage',
    current,
    {
      renderItem: (list, item) =>
        equipmentRow(document, list, item, candidates, submit, showChooser, current),
    },
  );
  slots.section.classList.add('宠物装备面板');
  slots.list.classList.add('宠物装备格子容器');
  slots.render();
  const chooser = element(document, content, 'div');
  chooser.className = 'network-pet-equipment-chooser';
  chooser.setAttribute('role', 'region');
  chooser.setAttribute('aria-label', '宠物装备选择');
  let opener;
  const target = () => data.slots.find((entry) => entry.slot === state.selectedSlot);
  const choices = pagedSection(
    document,
    chooser,
    '装备选择',
    'equipment',
    () => candidates(target()),
    state,
    'equipmentPage',
    current,
    {
      renderItem(list, item) {
        const row = identity(document, item, choiceClasses);
        const select = button(document, row, '选择', () => {
          if (!current() || !list.contains(row)) return;
          state.selectedItemId = item.id;
          update();
        });
        select.className = '宠物装备选择确认按钮';
        select.dataset.itemId = item.id;
        select.setAttribute('aria-label', `选择${item.name}`);
        list.appendChild(row);
      },
      onPageChange: () => {
        state.selectedItemId = null;
      },
      onRender: update,
    },
  );
  const actions = element(document, chooser, 'div');
  actions.className = 'pet-choice-actions';
  const cancel = button(document, actions, '返回', () => {
    if (current()) hideChooser();
  });
  cancel.dataset.action = 'cancel-equipment-choice';
  const confirm = button(document, actions, '装备', () => {
    const selected = target();
    if (current() && selected && state.selectedItemId)
      submit({ command: 'equip', slot: selected.slot, itemId: state.selectedItemId });
  });
  confirm.dataset.action = 'equip';
  function update() {
    let valid = false;
    for (const node of choices.list.querySelectorAll('[data-item-id]')) {
      const selected = node.dataset.itemId === state.selectedItemId;
      node.setAttribute('aria-pressed', selected ? 'true' : 'false');
      node.textContent = selected ? '已选' : '选择';
      node.parentElement.classList.toggle('selected', selected);
      valid ||= selected;
    }
    if (!valid) state.selectedItemId = null;
    confirm.disabled = !valid;
  }
  function hideChooser() {
    state.selectedSlot = state.selectedItemId = null;
    state.equipmentPage = 0;
    chooser.hidden = true;
    slots.section.hidden = false;
    choices.list.replaceChildren();
    opener?.focus();
  }
  function showChooser(selected, source) {
    opener = source;
    state.selectedSlot = selected.slot;
    chooser.hidden = false;
    slots.section.hidden = true;
    choices.heading.textContent = `选择${selected.slot}装备`;
    choices.render();
    if (source) choices.list.querySelector('button')?.focus();
  }
  if (target() && candidates(target()).length) showChooser(target());
  else hideChooser();
  return hideChooser;
}

export function createNetworkPetDialog(document, data, submit, options = {}) {
  const state = {
    slotPage: 0,
    skillPage: 0,
    equipmentPage: 0,
    selectedSlot: null,
    selectedItemId: null,
    ...options.viewState,
  };
  let alive = true;
  const current = () => alive && (options.isCurrent?.() ?? true);
  const previous = document.activeElement;
  const dialog = document.createElement('div');
  dialog.className = '宠物管理窗口 network-pet-dialog';
  if (options.animate === false) dialog.style.animation = 'none';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', `${data.title}管理`);
  const content = element(document, dialog, 'div');
  content.className = 'network-pet-dialog-content';
  const info = element(document, content, 'div');
  info.className = '宠物基本信息面板';
  renderPetInfo(info, data);
  if (data.icon) {
    const icon = document.createElement('span');
    icon.className = '宠物装备图标';
    icon.textContent = data.icon + ' ';
    info.querySelector('h3').prepend(icon);
  }
  const actions = element(document, content, 'div');
  actions.className = 'pet-actions';
  button(document, actions, data.deployed ? '召回' : '出战', () => {
    if (current()) submit({ command: data.deployed ? 'recall' : 'deploy' });
  });
  button(document, actions, `升级（${data.upgradeGold} 金币）`, () => {
    if (current()) submit({ command: 'upgrade' });
  });
  const hideChooser = equipmentPanel(document, content, data, state, submit, current);
  const skills = pagedSection(
    document,
    content,
    '技能',
    'skills',
    () => data.skills,
    state,
    'skillPage',
    current,
    {
      renderItem(list, skill) {
        const node = element(document, list, 'div');
        renderPetSkill(node, skill);
        node.classList.add('network-pet-skill');
      },
    },
  );
  skills.section.classList.add('宠物技能面板');
  skills.render();
  if (!data.skills.length) element(document, skills.list, 'small', '暂无技能');
  const close = button(document, dialog, '关闭', () => {
    if (current()) submit({ command: 'close' });
  });
  dialog.addEventListener('keydown', (event) => {
    if (!current()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (state.selectedSlot) hideChooser();
      else submit({ command: 'close' });
    }
    if (event.key === 'Tab') {
      const focusable = [...dialog.querySelectorAll('button:enabled')].filter(
        (node) => !node.closest('[hidden]'),
      );
      if (event.shiftKey && document.activeElement === focusable[0]) {
        event.preventDefault();
        close.focus();
      } else if (!event.shiftKey && document.activeElement === close) {
        event.preventDefault();
        focusable[0].focus();
      }
    }
  });
  document.body.appendChild(dialog);
  actions.firstElementChild.focus({ preventScroll: true });
  content.scrollTop = state.scrollTop ?? 0;
  return {
    getViewState: () => ({ ...state, scrollTop: content.scrollTop }),
    remove() {
      alive = false;
      const restore = dialog.contains(document.activeElement);
      dialog.remove();
      if (restore && previous?.isConnected) previous.focus?.();
    },
  };
}
