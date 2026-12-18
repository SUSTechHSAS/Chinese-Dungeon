import { createConsentPanel } from '../consent-panel.js';

const confirmation = Object.freeze({
  prefix: 'challenge-stone',
  confirmText: '开始挑战',
  cancelText: '暂不激活',
  pendingText: '正在等待服务器开始挑战…',
});

/** Active progress is a passive card, not a modal or a local gameplay pause. */
function createChallengeInformation(document, data, submit) {
  const result = data.phase === 'result';
  const previous = result ? document.activeElement : null;
  const panel = document.createElement('aside');
  const title = document.createElement('h3');
  const message = document.createElement('p');
  const wave = document.createElement('p');
  panel.className = 'network-challenge-stone-info network-challenge-stone-' + data.phase;
  panel.setAttribute('role', result ? 'region' : 'status');
  panel.setAttribute('aria-live', 'polite');
  panel.setAttribute('aria-label', data.title);
  Object.assign(panel.style, {
    position: 'fixed',
    right: '12px',
    bottom: '12px',
    width: '340px',
    maxWidth: 'calc(100vw - 24px)',
    maxHeight: '35vh',
    overflowY: 'auto',
    boxSizing: 'border-box',
    padding: '12px',
    border: '1px solid #c7a55a',
    borderRadius: '8px',
    color: '#fff',
    background: 'rgba(30, 24, 16, 0.94)',
    zIndex: result ? '10001' : '1000',
    pointerEvents: result ? 'auto' : 'none',
  });
  title.textContent = data.title;
  message.textContent = data.message;
  wave.textContent = (result ? '结算波数：' : '当前波数：') + data.wave;
  for (const node of [title, message, wave])
    Object.assign(node.style, { margin: '0 0 8px', overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' });
  panel.append(title, wave, message);
  const listeners = [];
  let removed = false,
    pending = false,
    choosing = false;
  let dismiss = null,
    status = null;
  const on = (type, listener, options) => {
    panel.addEventListener(type, listener, options);
    listeners.push(() => panel.removeEventListener(type, listener, options));
  };
  const setPending = (value) => {
    if (removed || typeof value !== 'boolean') return false;
    pending = value;
    if (dismiss) dismiss.disabled = pending || choosing;
    panel.setAttribute('aria-busy', String(pending || choosing));
    if (status) status.textContent = value ? '正在确认结算信息…' : '';
    return true;
  };
  const choose = () => {
    if (!result || removed || pending || choosing) return false;
    choosing = true;
    setPending(true);
    try {
      if (submit(true) === false) {
        setPending(false);
        if (!removed) status.textContent = '暂时无法提交，请等待同步后重试。';
        return false;
      }
      return true;
    } catch {
      setPending(false);
      if (!removed) status.textContent = '暂时无法提交，请等待同步后重试。';
      return false;
    } finally {
      choosing = false;
      if (!removed && dismiss) dismiss.disabled = pending;
    }
  };
  if (result) {
    dismiss = document.createElement('button');
    status = document.createElement('p');
    dismiss.type = 'button';
    dismiss.className = '确认按钮 确认按钮-确认 challenge-stone-dismiss';
    dismiss.textContent = '知道了';
    Object.assign(dismiss.style, { minHeight: '44px', minWidth: '44px', padding: '10px', font: 'inherit' });
    status.setAttribute('role', 'status');
    Object.assign(status.style, { margin: '8px 0 0', overflowWrap: 'anywhere' });
    const click = (event) => {
      if (!(event.detail > 1)) choose();
    };
    dismiss.addEventListener('click', click);
    listeners.push(() => dismiss.removeEventListener('click', click));
    on('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        choose();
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
      on(type, stop);
    for (const type of ['touchstart', 'touchend']) on(type, stop, { passive: true });
    panel.append(dismiss, status);
  }
  document.body.appendChild(panel);
  return {
    pending: setPending,
    remove() {
      if (removed) return;
      removed = true;
      const ownedFocus = result && panel.contains(document.activeElement);
      for (const stop of listeners) stop();
      panel.remove();
      if (ownedFocus && previous?.isConnected) previous.focus?.({ preventScroll: true });
    },
  };
}

/** This view never invokes stone methods, generates waves, restores cells or pays rewards. */
export function createNetworkChallengeStoneView(document, data, submit) {
  if (data.phase === 'confirm') return createConsentPanel(document, data, submit, confirmation);
  if (data.phase === 'active' || data.phase === 'result')
    return createChallengeInformation(document, data, submit);
  throw new TypeError('Unknown challenge-stone view phase');
}
