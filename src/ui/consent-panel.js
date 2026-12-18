let nextDialogId = 0;

/** A choice is a boolean. No inventory, movement, or settlement is owned by the panel. */
export function createConsentPanel(document, data, submit, options) {
  const previous = document.activeElement;
  const overlay = document.createElement('div'),
    dialog = document.createElement('div');
  const title = document.createElement('h3'),
    message = document.createElement('p');
  const status = document.createElement('p'),
    buttons = document.createElement('div');
  const confirm = document.createElement('button'),
    cancel = document.createElement('button');
  const id = options.prefix + '-' + ++nextDialogId;
  const listeners = [];
  let pending = false,
    choosing = false,
    removed = false;
  overlay.className = `确认对话框遮罩 ${options.prefix}-dialog network-${options.prefix}-dialog`;
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '12px',
    boxSizing: 'border-box',
    background: 'rgba(0, 0, 0, 0.65)',
    zIndex: '10008',
  });
  dialog.className = '确认对话框 ' + options.prefix + '-panel';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', id + '-title');
  dialog.setAttribute('aria-describedby', id + '-message');
  dialog.setAttribute('tabindex', '-1');
  Object.assign(dialog.style, {
    width: '480px',
    minWidth: '0',
    minHeight: '0',
    maxWidth: 'calc(100vw - 24px)',
    maxHeight: 'calc(100vh - 24px)',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    gap: 'clamp(6px, 2vh, 14px)',
    overflow: 'auto',
  });
  title.id = id + '-title';
  title.textContent = data.title;
  dialog.setAttribute('data-consent', options.prefix);
  Object.assign(title.style, { margin: '0', overflowWrap: 'anywhere' });
  message.id = id + '-message';
  message.textContent = data.message;
  Object.assign(message.style, {
    margin: '0',
    minHeight: '0',
    overflowY: 'auto',
    overflowWrap: 'anywhere',
    whiteSpace: 'pre-wrap',
    lineHeight: '1.6',
    textAlign: 'left',
  });
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  Object.assign(status.style, { margin: '0', minHeight: '1.4em', overflowWrap: 'anywhere' });
  buttons.className = '确认按钮容器';
  Object.assign(buttons.style, { display: 'flex', gap: '12px', flexWrap: 'wrap', flexShrink: '0' });
  confirm.className = '确认按钮 确认按钮-确认 ' + options.prefix + '-confirm';
  cancel.className = '确认按钮 确认按钮-取消 ' + options.prefix + '-cancel';
  confirm.textContent = options.confirmText;
  cancel.textContent = options.cancelText;
  for (const button of [confirm, cancel]) {
    button.type = 'button';
    Object.assign(button.style, {
      minHeight: '44px',
      minWidth: '44px',
      padding: '12px',
      flex: '1 1 110px',
      whiteSpace: 'normal',
      fontFamily: 'inherit',
      fontSize: '1rem',
    });
  }
  const on = (node, type, listener, options) => {
    node.addEventListener(type, listener, options);
    listeners.push(() => node.removeEventListener(type, listener, options));
  };
  const syncControls = () => {
    const busy = pending || choosing;
    if (busy && (document.activeElement === confirm || document.activeElement === cancel))
      dialog.focus({ preventScroll: true });
    confirm.disabled = cancel.disabled = busy;
    dialog.setAttribute('aria-busy', String(busy));
  };
  const setPending = (value) => {
    if (removed || typeof value !== 'boolean') return false;
    pending = value;
    syncControls();
    status.textContent = value ? options.pendingText : '';
    return true;
  };
  const choose = (accept) => {
    if (removed || pending || choosing) return false;
    choosing = true;
    setPending(true); // A synchronous local host also gets the same one-choice guard.
    try {
      if (submit(accept) === false) {
        setPending(false);
        if (!removed) status.textContent = '暂时无法提交，请重试。';
        return false;
      }
      return true;
    } catch (error) {
      if (removed) throw error;
      setPending(false);
      if (!removed) status.textContent = '暂时无法提交，请重试。';
      return false;
    } finally {
      choosing = false;
      if (!removed) syncControls();
    }
  };
  on(confirm, 'click', (event) => {
    if (!(event.detail > 1)) choose(true);
  });
  on(cancel, 'click', (event) => {
    if (!(event.detail > 1)) choose(false);
  });
  on(overlay, 'keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!event.repeat) choose(false);
    } else if (event.key === 'Tab') {
      event.preventDefault();
      const available = [details?.querySelector?.('[tabindex="0"]'), confirm, cancel].filter(
        (node) => node && !node.disabled,
      );
      if (!available.length) dialog.focus({ preventScroll: true });
      else {
        const index = available.indexOf(document.activeElement);
        const next =
          index < 0
            ? event.shiftKey
              ? available.length - 1
              : 0
            : (index + (event.shiftKey ? -1 : 1) + available.length) % available.length;
        available[next].focus({ preventScroll: true });
      }
    } else if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
  });
  const stop = (event) => event.stopPropagation();
  for (const type of [
    'keyup',
    'click',
    'dblclick',
    'pointerdown',
    'pointerup',
    'mousedown',
    'mouseup',
    'wheel',
  ])
    on(overlay, type, stop);
  for (const type of ['touchstart', 'touchend']) on(overlay, type, stop, { passive: true });
  buttons.append(confirm, cancel);
  dialog.append(title, message);
  const details = options.details?.(document, data);
  if (details) dialog.appendChild(details);
  dialog.append(status, buttons);
  options.decorate?.({ overlay, dialog, title, message, confirm, cancel });
  overlay.appendChild(dialog);
  document.body.appendChild(overlay);
  syncControls();
  cancel.focus({ preventScroll: true });
  return {
    pending: setPending,
    error() {
      if (!removed) status.textContent = '暂时无法提交，请重试。';
    },
    remove() {
      if (removed) return;
      removed = true;
      const ownedFocus = overlay.contains(document.activeElement) || document.activeElement === document.body;
      for (const off of listeners) off();
      overlay.remove();
      if (ownedFocus && previous?.isConnected) previous.focus?.({ preventScroll: true });
    },
  };
}
