import { roundDurability } from '../../features/items/durability.js';
import {
  createEnchantmentPanel,
  createEnchantmentOption,
  selectEnchantmentCard,
} from '../enchantments/panels.js';

function equipmentCard(document, entry, details) {
  const card = document.createElement('button');
  card.className = '物品条目 可附魔';
  card.dataset.equipmentId = entry.id;
  card.setAttribute('aria-pressed', 'false');
  const icon = document.createElement('div'),
    name = document.createElement('div'),
    type = document.createElement('small');
  icon.className = '物品图标';
  icon.textContent = details?.icon || (entry.type === '武器' ? '⚔️' : '🛡️');
  if (details?.color) icon.style.color = details.color;
  name.className = '物品名称';
  name.textContent = entry.name;
  type.textContent = entry.type + (details?.durability != null ? ` · 耐久 ${roundDurability(details.durability)}` : '');
  card.append(icon, name, type);
  return card;
}

export function createNetworkScrollDialog(
  document,
  data,
  submit,
  { viewState, equipmentInfo, allowedTypes } = {},
) {
  const dialog = createEnchantmentPanel(document),
    previous = document.activeElement;
  dialog.classList.add('network-scroll-dialog');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', data.title);
  if (viewState) dialog.style.animation = 'none';
  dialog.querySelector('.附魔标题').textContent = data.title;
  const choices = document.createElement('div'),
    list = dialog.querySelector('.附魔装备容器');
  choices.className = '附魔效果选项';
  choices.setAttribute('aria-label', '附魔效果');
  list.before(choices);
  const actions = document.createElement('div'),
    confirm = document.createElement('button'),
    cancel = document.createElement('button');
  actions.className = '附魔操作';
  confirm.className = cancel.className = '附魔确认按钮';
  confirm.textContent = '确认附魔';
  cancel.textContent = '取消';
  actions.append(cancel, confirm);
  list.after(actions);
  let choice = data.selectedChoice ?? (data.choices.length === 1 ? data.choices[0].index : viewState?.choice),
    equipmentId = viewState?.equipmentId;
  function select(card) {
    selectEnchantmentCard(list, card);
    for (const node of list.querySelectorAll('button'))
      node.setAttribute('aria-pressed', String(node === card));
    equipmentId = card.dataset.equipmentId;
    confirm.disabled = false;
  }
  function render() {
    list.replaceChildren();
    const effect = data.choices.find((entry) => entry.index === choice);
    const allowed = allowedTypes?.get(effect?.name);
    const saved = equipmentId;
    equipmentId = null;
    confirm.disabled = true;
    for (const node of choices.children)
      node.setAttribute('aria-pressed', String(node.dataset.choice === String(choice)));
    for (const entry of data.equipment) {
      if (!effect || (allowed && !allowed.includes(entry.type))) continue;
      const card = equipmentCard(document, entry, equipmentInfo?.get(entry.id));
      card.onclick = () => {
        if (list.contains(card)) select(card);
      };
      list.appendChild(card);
      if (entry.id === saved) select(card);
    }
    if (!list.childElementCount)
      list.textContent = effect
        ? `装备栏中没有适用的${allowed?.join('或') || '装备'}。`
        : '请先选择一个附魔效果';
  }
  for (const entry of data.choices) {
    const option = createEnchantmentOption(document, entry.name);
    option.dataset.choice = entry.index;
    option.disabled = data.selectedChoice != null || data.choices.length === 1;
    option.onclick = () => {
      if (option.disabled || choice === entry.index) return;
      choice = entry.index;
      equipmentId = null;
      render();
    };
    choices.appendChild(option);
  }
  render();
  const close = dialog.querySelector('.关闭按钮');
  close.setAttribute('aria-label', '关闭');
  cancel.onclick = close.onclick = () => submit({ cancel: true });
  confirm.onclick = () => {
    if (equipmentId) submit({ choice, equipmentId });
  };
  dialog.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      cancel.click();
    }
    if (event.key !== 'Tab') return;
    const buttons = [...dialog.querySelectorAll('button:enabled')];
    event.preventDefault();
    buttons[
      (buttons.indexOf(document.activeElement) + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length
    ].focus();
  });
  document.body.appendChild(dialog);
  (
    dialog.querySelector('[aria-pressed=true]:enabled') ??
    dialog.querySelector('[data-choice]:enabled, .可附魔') ??
    cancel
  ).focus({ preventScroll: true });
  list.scrollTop = viewState?.scrollTop ?? 0;
  return {
    getViewState: () => ({ choice, equipmentId, scrollTop: list.scrollTop }),
    remove() {
      const restore = dialog.contains(document.activeElement);
      dialog.remove();
      if (restore && previous?.isConnected) previous.focus?.();
    },
  };
}
