import { restoreGameSurfaceFocus } from '../input/game-focus.js';
import { renderTradeCard, renderAcquisitionDemandRows } from './lists.js';
import { renderRepairCard } from '../crafting/repair-card.js';

function add(parent, tag, className, text) {
  const node = parent.ownerDocument.createElement(tag);
  node.className = className;
  if (text != null) node.textContent = text;
  parent.appendChild(node);
  return node;
}

function offerList(dialog, repair, sale, requirements) {
  if (repair) return add(dialog, 'div', '重铸弹窗-items');
  if (!sale) return add(dialog, 'div', '库存列表');
  const content = add(dialog, 'div', '收购内容');
  if (requirements?.length) {
    const demand = add(content, 'div', '收购物品列表');
    add(demand, 'h4', '', '探险家想收购的物品');
    const container = add(demand, 'div', '库存列表');
    renderAcquisitionDemandRows({
      document: dialog.ownerDocument,
      container,
      requirements,
      requirementColor: () => '#fff',
    });
  }
  const owned = add(content, 'div', '玩家背包预览');
  add(owned, 'h4', '', '你拥有的（点击出售一件）');
  return add(owned, 'div', '库存列表');
}

function frame(document, data, repair, options) {
  const prefix = repair ? 'network-repair' : 'network-shop',
    sale = data.kind === 'sell';
  const overlay = document.createElement('div');
  overlay.className = `重铸遮罩 ${prefix}-dialog`;
  const dialog = add(overlay, 'div', `报价窗口 ${repair ? '重铸弹窗' : sale ? '收购窗口' : '交易窗口'}`);
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', data.title);
  const title = add(dialog, 'div', repair ? '重铸弹窗-header' : '窗口标题');
  add(title, 'strong', '', data.title);
  const count = add(title, 'small', '');
  const list = offerList(dialog, repair, sale, options.requirements);
  const buttons = data.offers.map((offer) => {
    const button = add(list, 'button', '');
    if (repair) {
      renderRepairCard(button, offer);
      add(button, 'div', '物品价格', `${offer.price} 金币`);
      button.setAttribute('aria-pressed', 'false');
    } else {
      renderTradeCard(button, data.kind, { ...options.details?.get(offer.itemId), ...offer });
    }
    button.classList.add(`${prefix}-offer`);
    button.dataset.offerId = offer.offerId;
    return { button, offer };
  });
  if (!buttons.length) list.textContent = repair ? '没有需要修复的装备。' : '没有可交易的物品。';
  const status = add(dialog, 'div', '报价提示');
  status.setAttribute('role', 'status');
  const footer = add(dialog, 'div', '交易底部');
  const balance = add(footer, 'div', '玩家金币');
  const confirm = repair ? add(footer, 'button', '菜单按钮 network-repair-confirm', '修复选中装备') : null;
  const close = add(footer, 'button', `按钮 ${prefix}-close`, repair ? '离开重铸台' : '离开商店');
  return { overlay, dialog, buttons, list, count, status, balance, confirm, close };
}

export function createQuoteDialog(document, data, submit, options = {}) {
  const { repair = false, canFocus = () => true } = options;
  const previous = document.activeElement;
  const { overlay, dialog, buttons, list, count, status, balance, confirm, close } = frame(
    document,
    data,
    repair,
    options,
  );
  let removed = false,
    pending = false,
    selected = null;
  let gold = data.balance,
    uses = data.remaining,
    available = null;
  function choose(id) {
    if (removed || pending) return;
    if (submit(id) === false && overlay.isConnected) status.textContent = '暂时无法提交，请重试。';
  }
  function refresh(amount = gold, remaining = uses, valid = available) {
    gold = amount;
    uses = remaining;
    available = valid;
    count.textContent = repair ? `修复台耐久 ${uses}/${data.maximumUses}` : `剩余交易 ${uses} 次`;
    balance.textContent = `持有金币：${gold}`;
    for (const { button, offer } of buttons) {
      const invalid =
        uses <= 0 || (data.kind !== 'sell' && offer.price > gold) || (valid && !valid.has(offer.offerId));
      button.disabled = pending || !!invalid;
      if (!repair) continue;
      if (invalid && selected === offer) selected = null;
      button.classList.toggle('selected', selected === offer);
      button.setAttribute('aria-pressed', String(selected === offer));
    }
    if (confirm) {
      confirm.disabled = pending || !selected;
      confirm.textContent = selected ? `修复 · ${selected.price} 金币` : '修复选中装备';
    }
    close.disabled = pending;
  }
  for (const { button, offer } of buttons)
    button.onclick = () => {
      if (removed || button.disabled) return;
      if (!repair) return choose(offer.offerId);
      selected = offer;
      status.textContent = '';
      refresh();
    };
  if (confirm)
    confirm.onclick = () => {
      if (selected) choose(selected.offerId);
    };
  close.onclick = () => choose(null);
  dialog.addEventListener('keydown', (event) => {
    if (removed) return;
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      choose(null);
    }
    if (event.key !== 'Tab') return;
    event.preventDefault();
    const nodes = [...dialog.querySelectorAll('button:enabled')];
    const index = nodes.indexOf(document.activeElement);
    if (nodes.length) nodes[(index + (event.shiftKey ? -1 : 1) + nodes.length) % nodes.length].focus();
  });
  dialog.addEventListener('keyup', (event) => event.stopPropagation());
  refresh();
  document.body.appendChild(overlay);
  if (canFocus())
    (repair ? (buttons.find((entry) => !entry.button.disabled)?.button ?? close) : close).focus();
  return {
    refresh,
    rebindSubmit(next) {
      submit = next;
    },
    captureViewState() {
      return {
        scrollTop: list.scrollTop,
        offerId: document.activeElement?.dataset?.offerId,
        closeFocused: document.activeElement === close,
        confirmFocused: document.activeElement === confirm,
        selected: selected?.offerId,
        price: selected?.price,
        itemId: selected?.itemId,
      };
    },
    restoreViewState(state) {
      if (!state) return;
      if (repair) {
        selected = buttons.find(
          ({ offer }) =>
            offer.offerId === state.selected && offer.price === state.price && offer.itemId === state.itemId,
        )?.offer;
        refresh();
      }
      const target = state.closeFocused
        ? close
        : state.confirmFocused
          ? confirm
          : buttons.find((entry) => entry.offer.offerId === state.offerId)?.button;
      if (canFocus() && target && !target.disabled) target.focus({ preventScroll: true });
      if (Number.isFinite(state.scrollTop) && state.scrollTop >= 0) list.scrollTop = state.scrollTop;
    },
    pending(value) {
      pending = value;
      status.textContent = value ? '正在修复…' : '';
      refresh();
    },
    remove() {
      if (removed) return;
      removed = true;
      const restore = overlay.contains(document.activeElement) || document.activeElement === document.body;
      overlay.remove();
      if (!restore || !canFocus()) return;
      if (repair && previous?.isConnected) previous.focus();
      else restoreGameSurfaceFocus(document, overlay);
    },
  };
}
