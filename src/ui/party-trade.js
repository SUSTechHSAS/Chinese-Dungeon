import { restoreGameSurfaceFocus } from './input/game-focus.js';

function describeItem(item) {
  return `${item.icon} ${item.name}${item.count > 1 ? ` ×${item.count}` : ''}${item.equipped ? '（已装备，成交时卸下）' : ''}`;
}

function renderItems(document, list, items) {
  list.replaceChildren();
  if (!items.length) {
    const empty = document.createElement('li');
    empty.textContent = '没有报价物品';
    list.appendChild(empty);
    return;
  }
  for (const item of items) {
    const row = document.createElement('li');
    row.dataset.tradeSummaryId = item.id;
    row.textContent = describeItem(item);
    if (item.attachments?.length) {
      const attachments = document.createElement('ul');
      attachments.style.paddingLeft = '18px';
      for (const part of item.attachments) {
        const entry = document.createElement('li');
        entry.textContent = `随附：${describeItem(part)}`;
        attachments.appendChild(entry);
      }
      row.appendChild(attachments);
    }
    list.appendChild(row);
  }
}

/** A display-only, controlled trade view. No native item or player method belongs here. */
export function createPartyTradeView(platform, { canFocus = () => true } = {}) {
  const document = platform.document;
  let disposed = false;
  let model = null;
  let focusedOnce = false;
  let focusFrame = null;
  let selectionKey = null;
  let selectionGeneration = 0;
  let inputs = new Map();
  const overlay = document.createElement('div');
  overlay.id = '队友交易遮罩';
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '22000',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '12px',
    boxSizing: 'border-box',
    background: 'rgba(0, 0, 0, 0.75)',
  });
  const dialog = document.createElement('section');
  dialog.id = '队友交易窗口';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', '队友交易标题');
  dialog.tabIndex = -1;
  Object.assign(dialog.style, {
    width: '100%',
    maxWidth: '720px',
    maxHeight: 'calc(100vh - 24px)',
    overflow: 'auto',
    boxSizing: 'border-box',
    padding: '16px',
    color: '#fff',
    background: '#20242c',
    border: '1px solid #75bfff',
    borderRadius: '10px',
    font: '16px sans-serif',
  });
  const title = document.createElement('h3');
  title.id = '队友交易标题';
  title.style.margin = '0 0 12px';
  const status = document.createElement('p');
  status.id = '队友交易状态';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.style.lineHeight = '1.5';
  const quotes = document.createElement('div');
  quotes.id = '队友交易报价';
  Object.assign(quotes.style, {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))',
    gap: '12px',
  });
  const panels = ['you', 'peer'].map((kind) => {
    const section = document.createElement('section');
    section.dataset.tradeSide = kind;
    Object.assign(section.style, { background: '#151922', borderRadius: '6px', padding: '12px' });
    const heading = document.createElement('h4');
    heading.style.margin = '0 0 8px';
    const accepted = document.createElement('div');
    accepted.dataset.tradeAcceptedLabel = kind;
    accepted.style.marginBottom = '8px';
    const list = document.createElement('ul');
    Object.assign(list.style, { margin: '0', paddingLeft: '20px', lineHeight: '1.6' });
    section.append(heading, accepted, list);
    quotes.appendChild(section);
    return { section, heading, accepted, list, itemsKey: null };
  });
  const selectionTitle = document.createElement('h4');
  selectionTitle.textContent = '选择自己的背包物品';
  const selectionHelp = document.createElement('p');
  selectionHelp.textContent = '仅修改本地选择；提交后由服务器更新报价。随附物品以服务器报价为准。';
  Object.assign(selectionHelp.style, { color: '#c8d2e4', fontSize: '13px', lineHeight: '1.5' });
  const selectedCount = document.createElement('div');
  selectedCount.id = '队友交易选中数量';
  const inventory = document.createElement('div');
  inventory.id = '队友交易选品';
  Object.assign(inventory.style, { maxHeight: '230px', overflow: 'auto', margin: '8px 0 12px' });
  const footer = document.createElement('div');
  Object.assign(footer.style, { display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'flex-end' });
  const button = (action, background) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.dataset.tradeAction = action;
    element.className = '按钮';
    Object.assign(element.style, {
      minHeight: '42px',
      padding: '8px 14px',
      touchAction: 'manipulation',
      background,
      color: '#fff',
      border: '1px solid #8793a6',
      borderRadius: '5px',
    });
    footer.appendChild(element);
    return element;
  };
  const offer = button('offer', '#285a80');
  const confirm = button('confirm', '#29693b');
  const cancel = button('cancel', '#5a3b3b');
  dialog.append(title, status, quotes, selectionTitle, selectionHelp, selectedCount, inventory, footer);
  overlay.appendChild(dialog);

  const focusable = () =>
    [...dialog.querySelectorAll('input:not([disabled]), button:not([disabled])')].filter(
      (element) => element.style.display !== 'none',
    );
  const focus = () => {
    if (disposed || !canFocus()) return;
    (focusable()[0] ?? dialog).focus();
  };
  overlay.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!disposed && !cancel.disabled) model?.onCancel?.();
    } else if (event.key === 'Tab') {
      const elements = focusable();
      if (!elements.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = elements[0],
        last = elements.at(-1);
      if (
        event.shiftKey &&
        (document.activeElement === first || !elements.includes(document.activeElement))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || !elements.includes(document.activeElement))
      ) {
        event.preventDefault();
        first.focus();
      }
    }
  });
  overlay.addEventListener('keyup', (event) => event.stopPropagation());
  overlay.addEventListener('click', (event) => {
    event.stopPropagation();
    if (event.target === overlay && !disposed && !cancel.disabled) model?.onCancel?.();
  });
  document.body.appendChild(overlay);

  return {
    focus,
    update(next) {
      if (disposed) return false;
      const oldFocusId = document.activeElement?.dataset?.tradeItemId;
      model = next;
      overlay.dataset.tradeMode = next.mode;
      if (next.data) {
        overlay.dataset.tradeOfferId = next.data.offerId;
        overlay.dataset.tradeOfferRevision = String(next.data.offerRevision);
      } else {
        delete overlay.dataset.tradeOfferId;
        delete overlay.dataset.tradeOfferRevision;
      }
      overlay.setAttribute('aria-busy', String(next.pending));
      title.textContent = `与 ${next.peerName} 交易`;
      status.textContent = next.status;
      const own = next.data?.sides.find((side) => side.id === next.data.you);
      const peer = next.data?.sides.find((side) => side.id !== next.data.you);
      const choices = new Set(next.selectedIds);
      for (const [index, side] of [own, peer].entries()) {
        const panel = panels[index];
        panel.heading.textContent = index === 0 ? '你的报价' : `${next.peerName} 的报价`;
        panel.section.dataset.tradeAccepted = String(side?.accepted === true);
        panel.accepted.textContent =
          next.mode === 'picker'
            ? index === 0
              ? '本地选择，尚未提交'
              : '尚未发出请求'
            : side.accepted
              ? '已确认当前报价'
              : '尚未确认';
        panel.accepted.style.color = side?.accepted ? '#8be0a0' : '#cbd3df';
        const items =
          side?.items ?? (index === 0 ? next.inventory.filter((item) => choices.has(item.id)) : []);
        const itemsKey = JSON.stringify(items);
        if (itemsKey !== panel.itemsKey) {
          renderItems(document, panel.list, items);
          panel.itemsKey = itemsKey;
        }
      }
      selectedCount.textContent = `已选 ${choices.size} 件${next.dirty && next.mode !== 'picker' ? '（修改尚未提交）' : ''}`;
      const nextSelectionKey = JSON.stringify([
        next.inventory.map((item) => [item.id, item.name, item.icon, item.count]),
        [...choices].sort(),
        next.disabled || next.pending,
      ]);
      if (nextSelectionKey !== selectionKey) {
        selectionKey = nextSelectionKey;
        const generation = ++selectionGeneration;
        inventory.replaceChildren();
        inputs = new Map();
        if (!next.inventory.length) {
          const empty = document.createElement('p');
          empty.textContent = '自己的背包中没有可选择的物品。';
          inventory.appendChild(empty);
        }
        for (const item of next.inventory) {
          const label = document.createElement('label');
          Object.assign(label.style, {
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            minHeight: '42px',
            padding: '4px 8px',
            cursor: 'pointer',
            boxSizing: 'border-box',
          });
          const input = document.createElement('input');
          input.type = 'checkbox';
          input.dataset.tradeItemId = item.id;
          input.checked = choices.has(item.id);
          input.disabled = next.disabled || next.pending;
          input.setAttribute('aria-label', `选择 ${item.name}`);
          Object.assign(input.style, { width: '20px', height: '20px', flexShrink: '0' });
          input.addEventListener('change', () => {
            if (disposed || generation !== selectionGeneration || input.disabled) return;
            const selected = [...inventory.querySelectorAll('input:checked')].map(
              (element) => element.dataset.tradeItemId,
            );
            if (
              model?.onSelect?.(selected) === false &&
              !disposed &&
              model &&
              generation === selectionGeneration
            )
              input.checked = model.selectedIds.includes(item.id);
          });
          const text = document.createElement('span');
          text.textContent = describeItem(item);
          label.append(input, text);
          inventory.appendChild(label);
          inputs.set(item.id, input);
        }
      }
      offer.textContent = next.mode === 'picker' ? '发出交易请求' : '提交新报价';
      offer.disabled = next.offerDisabled;
      confirm.textContent = own?.accepted ? '已确认，等待队友' : '确认当前双方报价';
      confirm.style.display = next.mode === 'picker' ? 'none' : '';
      confirm.disabled = next.confirmDisabled;
      cancel.textContent = next.mode === 'picker' ? '关闭' : '取消交易';
      cancel.disabled = next.cancelDisabled;
      for (const [element, handler] of [
        [offer, next.onOffer],
        [confirm, next.onConfirm],
        [cancel, next.onCancel],
      ])
        element.onclick = () => {
          if (!disposed && !element.disabled) handler?.();
        };
      if (
        canFocus() &&
        oldFocusId &&
        inputs.get(oldFocusId) &&
        !inputs.get(oldFocusId).disabled &&
        document.activeElement !== inputs.get(oldFocusId)
      )
        inputs.get(oldFocusId).focus();
      if (!focusedOnce) {
        focusedOnce = true;
        if (typeof platform.requestAnimationFrame === 'function')
          focusFrame = platform.requestAnimationFrame.call(void 0, () => {
            focusFrame = null;
            focus();
          });
        else focus();
      }
      return true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (focusFrame !== null) platform.cancelAnimationFrame?.call(void 0, focusFrame);
      focusFrame = null;
      model = null;
      selectionGeneration++;
      inputs.clear();
      overlay.remove();
      if (canFocus()) restoreGameSurfaceFocus(document, overlay);
    },
  };
}
