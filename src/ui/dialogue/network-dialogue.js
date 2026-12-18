import { createFeePanel } from './fee-panel.js';

let nextViewId = 0;

/** Host-authored dialogue is safe text, not HTML or a client-side action/configuration program. */
export function createNetworkDialogueView(document, data, submit) {
  if (data.type === 'feeNpc') {
    return createFeePanel(
      document,
      {
        title: data.title,
        message: data.text,
        network: true,
        confirmText: data.choices[0].label,
      },
      (accept) => submit(accept ? { choiceId: 'accept' } : { accept: false }),
    );
  }
  const previous = document.activeElement;
  const overlay = document.createElement('div'),
    panel = document.createElement('div'),
    title = document.createElement('h3'),
    text = document.createElement('div'),
    interactions = document.createElement('div'),
    status = document.createElement('p'),
    cancel = document.createElement('button');
  const id = 'network-dialogue-' + ++nextViewId;
  const controls = [],
    listeners = [];
  let pending = false,
    choosing = false,
    removed = false,
    input = null;
  overlay.className = 'galgame-overlay network-dialogue-overlay';
  Object.assign(overlay.style, { padding: '12px', boxSizing: 'border-box' });
  panel.className = 'galgame-container network-dialogue-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', id + '-title');
  panel.setAttribute('aria-describedby', id + '-text');
  panel.setAttribute('tabindex', '-1');
  Object.assign(panel.style, {
    width: '100%',
    maxWidth: '960px',
    maxHeight: 'calc(100vh - 24px)',
    minHeight: '0',
    minWidth: '0',
    padding: '16px',
    boxSizing: 'border-box',
    alignSelf: 'center',
    overflow: 'hidden',
  });
  title.className = 'galgame-name-tag';
  title.id = id + '-title';
  title.textContent = data.title;
  Object.assign(title.style, {
    position: 'static',
    margin: '0',
    alignSelf: 'flex-start',
    overflowWrap: 'anywhere',
  });
  text.className = 'galgame-text';
  text.id = id + '-text';
  text.textContent = data.text;
  Object.assign(text.style, {
    minHeight: '0',
    overflowY: 'auto',
    overflowWrap: 'anywhere',
    whiteSpace: 'pre-wrap',
  });
  interactions.className = data.mode === 'input' ? 'galgame-input-wrapper' : 'galgame-options-container';
  Object.assign(interactions.style, {
    minHeight: '0',
    minWidth: '0',
    maxHeight: '40vh',
    overflowY: 'auto',
    flexWrap: 'wrap',
    overscrollBehavior: 'contain',
    flexShrink: '0',
  });
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  Object.assign(status.style, { margin: '0', minHeight: '1.4em', overflowWrap: 'anywhere', flexShrink: '0' });
  const on = (node, name, listener, options) => {
    node.addEventListener(name, listener, options);
    listeners.push(() => node.removeEventListener(name, listener, options));
  };
  const available = () => controls.filter((control) => !control.disabled);
  const sync = () => {
    const busy = pending || choosing;
    for (const control of controls) control.disabled = busy;
    panel.setAttribute('aria-busy', String(busy));
    if (busy && controls.includes(document.activeElement)) panel.focus({ preventScroll: true });
  };
  const setPending = (value) => {
    if (removed || typeof value !== 'boolean') return false;
    pending = value;
    status.textContent = value ? '正在等待对话回应…' : '';
    sync();
    return true;
  };
  const retry = () => {
    if (!removed) status.textContent = '暂时无法提交，请重试。';
  };
  const choose = (selection) => {
    if (removed || pending || choosing) return false;
    choosing = true;
    setPending(true);
    try {
      if (submit(selection) !== false) return true;
    } catch {
      // A display must not leak a transport error or evaluate any server-supplied action.
    } finally {
      choosing = false;
      if (!removed) sync();
    }
    setPending(false);
    retry();
    return false;
  };
  const button = (label, className, selection) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'galgame-btn ' + className;
    element.textContent = label;
    Object.assign(element.style, {
      minHeight: '44px',
      minWidth: '44px',
      padding: '10px 16px',
      whiteSpace: 'normal',
      overflowWrap: 'anywhere',
      flex: '1 1 160px',
      font: 'inherit',
    });
    on(element, 'click', (event) => {
      if (!(event.detail > 1)) choose(typeof selection === 'function' ? selection() : selection);
    });
    controls.push(element);
    return element;
  };
  if (data.mode === 'input') {
    input = document.createElement('input');
    input.type = 'text';
    input.className = 'galgame-input network-dialogue-input';
    input.maxLength = 4096;
    input.autocomplete = 'off';
    input.placeholder = data.placeholder ?? '在此输入...';
    input.setAttribute('aria-label', '对话输入');
    Object.assign(input.style, {
      minWidth: '0',
      minHeight: '44px',
      flex: '1 1 200px',
      boxSizing: 'border-box',
    });
    controls.push(input);
    on(input, 'keydown', (event) => {
      if (event.key === 'Enter' && !event.repeat && !event.isComposing && event.keyCode !== 229) {
        event.preventDefault();
        choose({ text: input.value.trim() });
      }
    });
    interactions.append(
      input,
      button('确认', 'network-dialogue-submit', () => ({ text: input.value.trim() })),
    );
  } else if (data.mode === 'options') {
    for (const choice of data.choices) {
      const option = button(choice.label, 'network-dialogue-choice', { choiceId: choice.id });
      option.dataset.choiceId = choice.id;
      if (!choice.label) option.setAttribute('aria-label', '对话选项');
      interactions.appendChild(option);
    }
  } else interactions.appendChild(button('继续 ▼', 'network-dialogue-continue', {}));
  cancel.type = 'button';
  cancel.className = 'galgame-btn network-dialogue-cancel';
  cancel.textContent = '结束对话';
  Object.assign(cancel.style, {
    minHeight: '44px',
    minWidth: '44px',
    padding: '10px 16px',
    flexShrink: '0',
    font: 'inherit',
  });
  controls.push(cancel);
  on(cancel, 'click', (event) => {
    if (!(event.detail > 1)) choose({ accept: false });
  });
  on(overlay, 'keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!event.repeat) choose({ accept: false });
    } else if (event.key === 'Tab') {
      event.preventDefault();
      const items = available(),
        index = items.indexOf(document.activeElement);
      if (!items.length) panel.focus({ preventScroll: true });
      else
        items[
          index < 0
            ? event.shiftKey
              ? items.length - 1
              : 0
            : (index + (event.shiftKey ? -1 : 1) + items.length) % items.length
        ].focus({ preventScroll: true });
    } else if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
  });
  const stop = (event) => event.stopPropagation();
  for (const name of [
    'keyup',
    'click',
    'dblclick',
    'pointerdown',
    'pointerup',
    'mousedown',
    'mouseup',
    'wheel',
  ])
    on(overlay, name, stop);
  for (const name of ['touchstart', 'touchend']) on(overlay, name, stop, { passive: true });
  panel.append(title, text, interactions, status, cancel);
  overlay.appendChild(panel);
  try {
    document.body.appendChild(overlay);
    sync();
    (input ?? controls[0] ?? panel).focus({ preventScroll: true });
  } catch (error) {
    removed = true;
    for (const off of listeners) off();
    overlay.remove();
    throw error;
  }
  return {
    pending: setPending,
    error: retry,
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
