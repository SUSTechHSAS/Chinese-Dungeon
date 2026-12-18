import { canReconfirmRecovery } from '../../features/network/team-recovery-state.js';

let nextViewId = 0;

/** Safe consent and proposal-switch UI; no gameplay runs in the view. */
export function createNetworkTeamRecoveryView(
  document,
  data,
  submit,
  leave,
  switchProposal,
  { enter = true } = {},
) {
  const previous = document.activeElement,
    overlay = document.createElement('div'),
    panel = document.createElement('div'),
    title = document.createElement('h3'),
    message = document.createElement('p'),
    tally = document.createElement('p'),
    status = document.createElement('p'),
    actions = document.createElement('div'),
    confirm = document.createElement('button'),
    decline = document.createElement('button'),
    switchControl = document.createElement('button'),
    quit = document.createElement('button');
  const id = 'network-team-recovery-' + ++nextViewId,
    controls = [confirm, decline, switchControl, quit],
    listeners = [];
  let current = data,
    pending = false,
    choosing = false,
    leaving = false,
    removed = false,
    error = '';
  overlay.className = 'network-team-recovery-overlay';
  if (enter) overlay.classList.add('死亡入场');
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '12px',
    boxSizing: 'border-box',
    background: 'rgba(0, 0, 0, 0.72)',
    color: '#fff',
    zIndex: '23000',
    overflowY: 'auto',
  });
  panel.className = 'network-team-recovery-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', id + '-title');
  panel.setAttribute('aria-describedby', id + '-message');
  panel.setAttribute('tabindex', '-1');
  Object.assign(panel.style, {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    width: '100%',
    maxWidth: '520px',
    maxHeight: 'calc(100dvh - 24px)',
    minWidth: '0',
    minHeight: '0',
    padding: '20px',
    boxSizing: 'border-box',
    background: '#241c22',
    border: '1px solid #a65b6b',
    borderRadius: '12px',
    overflowY: 'auto',
  });
  title.id = id + '-title';
  title.style.margin = '0';
  message.id = id + '-message';
  Object.assign(message.style, {
    margin: '0',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    flexShrink: '0',
  });
  tally.setAttribute('aria-live', 'polite');
  tally.style.margin = '0';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  Object.assign(status.style, { margin: '0', minHeight: '1.5em', overflowWrap: 'anywhere' });
  Object.assign(actions.style, { display: 'flex', flexWrap: 'wrap', gap: '12px', flexShrink: '0' });
  confirm.className = 'network-team-recovery-confirm';
  decline.className = 'network-team-recovery-decline';
  switchControl.className = 'network-team-recovery-switch';
  quit.className = 'network-team-recovery-leave';
  quit.textContent = '离开本局';
  for (const button of controls) {
    button.type = 'button';
    Object.assign(button.style, {
      flex: '1 1 160px',
      minWidth: '44px',
      minHeight: '44px',
      padding: '10px 16px',
      font: 'inherit',
      whiteSpace: 'normal',
      overflowWrap: 'anywhere',
    });
  }
  const on = (node, name, listener, options) => {
    node.addEventListener(name, listener, options);
    listeners.push(() => node.removeEventListener(name, listener, options));
  };
  const available = () => controls.filter((button) => !button.disabled);
  const refresh = () => {
    if (removed) return;
    const busy = pending || choosing || leaving,
      reconfirm = canReconfirmRecovery(current),
      restarting = current.type === 'teamRestart',
      recovery = restarting ? '重新开始' : '保留物品复活';
    title.textContent = restarting ? '全队重新开始' : '全队保留物品复活';
    confirm.textContent = reconfirm ? '再次确认' + recovery : '同意' + recovery;
    switchControl.textContent = restarting ? '改为保留物品复活' : '改为重新开始';
    message.textContent = current.message.replace(/已确认 \d+\/\d+。$/, '');
    tally.textContent = `队伍确认：${current.required - current.remaining} / ${current.required}`;
    confirm.disabled = busy || (current.accepted && !reconfirm) || !current.canRespawn;
    decline.disabled = busy || !current.accepted;
    switchControl.disabled = busy || typeof switchProposal !== 'function';
    quit.disabled = leaving || typeof leave !== 'function';
    decline.textContent = '撤回同意';
    decline.hidden = !current.accepted;
    const defaultStatus = busy
      ? '正在等待服务器确认…'
      : !current.canRespawn
        ? '当前方案不能执行；可以请求切换方案，是否允许由服务器判断。'
        : reconfirm
          ? '在线队员已全部同意，任一人再次确认后生效。'
          : current.accepted
            ? `你已同意，等待其余队友（${current.remaining}）。`
            : '切换方案后，全队需要重新确认。';
    status.textContent = leaving ? '正在离开本局…' : error || defaultStatus;
    panel.setAttribute('aria-busy', String(busy));
    if (controls.includes(document.activeElement) && document.activeElement.disabled)
      panel.focus({ preventScroll: true });
  };
  const setPending = (value) => {
    if (removed || typeof value !== 'boolean') return false;
    pending = value;
    error = '';
    refresh();
    return true;
  };
  const retry = (text = '暂时无法提交，请等待最新提案后重试。') => {
    if (removed) return false;
    error = typeof text === 'string' ? text : '暂时无法提交，请重试。';
    refresh();
    return true;
  };
  const request = (send) => {
    if (removed || pending || choosing || leaving || typeof send !== 'function') return false;
    choosing = true;
    setPending(true);
    let sent = false;
    try {
      sent = send() !== false;
    } catch {
      // A transport failure cannot become local consent or a legacy respawn callback.
    } finally {
      choosing = false;
      if (!sent && !removed) {
        setPending(false);
        retry();
      } else refresh();
    }
    return sent;
  };
  const choose = (accept) => {
    if ((accept === current.accepted && !canReconfirmRecovery(current)) || (accept && !current.canRespawn))
      return false;
    return request(() => submit(accept));
  };
  on(confirm, 'click', (event) => {
    if (!(event.detail > 1)) choose(true);
  });
  on(decline, 'click', (event) => {
    if (!(event.detail > 1)) choose(false);
  });
  on(switchControl, 'click', (event) => {
    if (!(event.detail > 1)) request(switchProposal);
  });
  on(quit, 'click', (event) => {
    if (event.detail > 1 || removed || leaving || typeof leave !== 'function') return;
    leaving = true;
    refresh();
    let left = false;
    try {
      left = leave() !== false;
    } catch {
      // The application/session owns leaving; the view must not reset or revive the player.
    } finally {
      if (!left && !removed) {
        leaving = false;
        retry('暂时无法退出，请重试。');
      }
    }
  });
  on(overlay, 'keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!pending && !event.repeat) retry('请通过按钮确认、撤回同意或切换方案，结果由服务器决定。');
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
    'pointermove',
    'pointercancel',
    'mousedown',
    'mouseup',
    'mousemove',
    'contextmenu',
    'wheel',
  ])
    on(overlay, name, stop);
  for (const name of ['touchstart', 'touchmove', 'touchend', 'touchcancel'])
    on(overlay, name, stop, { passive: true });
  actions.append(confirm, decline, switchControl, quit);
  panel.append(title, message, tally, status, actions);
  overlay.appendChild(panel);
  try {
    document.body.appendChild(overlay);
    refresh();
    (available()[0] ?? panel).focus({ preventScroll: true });
  } catch (failure) {
    removed = true;
    for (const off of listeners) off();
    overlay.remove();
    throw failure;
  }
  return {
    update(next) {
      if (removed) return false;
      current = next;
      error = '';
      refresh();
      return true;
    },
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
