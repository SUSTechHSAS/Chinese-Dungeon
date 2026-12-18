import {
  getEndingPanelElements,
  renderEndingStatistics,
  renderHardcoreEnding,
  renderRatedEnding,
  revealEndingPanel,
} from '../input/ending-panel.js';

const owners = new WeakMap();

function statisticsRows(statistics) {
  return {
    游戏时长: {
      图标: '⏱',
      数值: `${Math.floor(statistics.elapsedSeconds / 60)}分 ${statistics.elapsedSeconds % 60}秒`,
    },
    击杀怪物: { 图标: '⚔', 数值: String(statistics.kills) },
    探索回合: { 图标: '👣', 数值: String(statistics.turns) },
    持有金币: { 图标: '🪙', 数值: String(statistics.gold) },
    承受伤害: { 图标: '❤', 数值: statistics.damageTaken.toFixed(1) },
    死亡次数: { 图标: '☠', 数值: String(statistics.deathCount) },
    结算层数: { 图标: '⚑', 数值: String(statistics.floor) },
  };
}

function buttonState(button) {
  return { text: button.textContent, disabled: button.disabled, title: button.title };
}

function restoreButton(button, saved, handler) {
  if (button.onclick !== handler) return;
  // Offline ending presentation binds its own actions afresh. Never revive an old reset/export closure.
  button.onclick = null;
  button.textContent = saved.text;
  button.disabled = saved.disabled;
  button.title = saved.title;
}

/** Reuse the original panel, but only display frozen host data and submit typed consent. */
export function createNativeEndingView(document, data, submit, leave, { current, you } = {}) {
  const mask = document.getElementById('结算界面遮罩');
  if (!mask) throw new TypeError('Native ending requires the original ending panel');
  owners.get(mask)?.remove();
  const defeat = data.version === 2 && data.kind === 'hardcoreDefeat',
    capabilities = { getDocument: () => document },
    nodes = getEndingPanelElements(capabilities),
    panel = mask.querySelector('.结算界面') ?? mask,
    actions = nodes.返回按钮?.parentElement;
  if (Object.values(nodes).some((node) => !node) || !actions)
    throw new TypeError('Native ending panel is incomplete');
  const existingContinue = document.getElementById('结算继续探索按钮');
  if (existingContinue && !actions.contains(existingContinue))
    throw new TypeError('Native ending continue control belongs to another panel');
  const continueButton = existingContinue ?? document.createElement('button'),
    section = document.createElement('div'),
    tally = document.createElement('p'),
    status = document.createElement('p'),
    members = document.createElement('ul'),
    saveNote = document.createElement('p'),
    previousFocus = document.activeElement,
    returnState = buttonState(nodes.返回按钮),
    exportState = buttonState(nodes.导出存档按钮),
    continueState = buttonState(continueButton),
    oldPanelStyle = { maxHeight: panel.style.maxHeight, overflowY: panel.style.overflowY },
    oldMaskOverflow = mask.style.overflowY,
    oldActionStyle = {
      display: actions.style.display,
      flexWrap: actions.style.flexWrap,
      gap: actions.style.gap,
      justifyContent: actions.style.justifyContent,
    },
    controlStyles = [continueButton, nodes.返回按钮, nodes.导出存档按钮].map((button) => [
      button,
      Object.fromEntries(
        ['flex', 'minWidth', 'maxWidth', 'minHeight', 'padding', 'whiteSpace', 'overflowWrap'].map((key) => [
          key,
          button.style[key],
        ]),
      ),
    ]),
    attributes = ['role', 'aria-modal', 'aria-busy', 'tabindex'].map((key) => [key, panel.getAttribute(key)]),
    listeners = [],
    lease = { remove: null };
  let removed = false,
    pending = false,
    choosing = false,
    leaving = false,
    error = '';
  const owned = () => !removed && owners.get(mask) === lease;
  const live = () => {
    if (!owned()) return false;
    try {
      return typeof current === 'function' && current() === true;
    } catch {
      return false;
    }
  };
  const availableControls = () => [continueButton, nodes.返回按钮].filter((button) => !button.disabled);
  const refresh = () => {
    if (!owned()) return false;
    const self = data.participants.find((member) => member.id === you),
      unavailable = data.participants.filter((member) => !member.available).length,
      busy = pending || choosing || leaving,
      eligible = !defeat && data.canContinue && !!self && (data.consent || self.available);
    continueButton.textContent = defeat
      ? '极限模式已结束'
      : data.consent
        ? '撤回续探同意'
        : '继续探索（同意）';
    continueButton.disabled = busy || !live() || !eligible;
    continueButton.title = defeat
      ? '极限模式败局不能继续探索或复活'
      : !data.canContinue
        ? '只有原第15层奖杯结算可以提出继续探索'
        : !self?.available && !data.consent
          ? '当前身体不可确认；是否可继续由服务器判断'
          : '全员确认后由服务器继续探索，不会在本地切换楼层';
    nodes.返回按钮.disabled = leaving || !live();
    nodes.导出存档按钮.disabled = true;
    tally.textContent = defeat
      ? '极限模式冒险已由服务器结算，不提供继续探索或复活。'
      : data.canContinue
        ? `队伍确认：${data.participants.filter((member) => member.accepted).length} / ${data.participants.length}；剩余 ${data.remaining}`
        : '本次胜利已由服务器结算，不提供继续探索。';
    const defaultStatus =
      pending || choosing
        ? '正在等待服务器确认…'
        : defeat
          ? '本次冒险已结束，可以离开房间；再次连接不会重新结算。'
          : !data.canContinue
            ? '可以离开房间；再次连接不会重新结算。'
            : data.consent
              ? data.remaining === 0
                ? '全队已确认，等待服务器继续探索。'
                : `你已同意，等待其余队友（${data.remaining}）。`
              : '你尚未同意；所有队友确认后，服务器才会继续探索。';
    status.textContent = leaving
      ? '正在离开房间…'
      : error || defaultStatus + (!defeat && unavailable ? ` ${unavailable} 位队友离线或身体暂不可用。` : '');
    panel.setAttribute('aria-busy', String(busy));
    return true;
  };
  const consentHandler = (event) => {
    if (defeat || event?.detail > 1 || !live() || pending || choosing || leaving || continueButton.disabled)
      return false;
    choosing = true;
    pending = true;
    error = '';
    refresh();
    let sent = false;
    try {
      sent = typeof submit === 'function' && submit(!data.consent) !== false;
    } catch {
      // A failed send never becomes local consent, a reward, or a floor transition.
    } finally {
      choosing = false;
      if (!sent && owned()) {
        pending = false;
        if (!error) error = '确认未发出，请等待最新服务器状态后重试。';
      }
      refresh();
    }
    return sent;
  };
  const leaveHandler = (event) => {
    if (event?.detail > 1 || !live() || leaving || typeof leave !== 'function') return false;
    leaving = true;
    refresh();
    let left = false;
    try {
      left = leave() !== false;
    } catch {
      // Only the session owns leaveSession and connection teardown. No reset callback runs here.
    } finally {
      if (!left && owned()) {
        leaving = false;
        error = '暂时无法离开房间，请重试。';
        refresh();
      }
    }
    return left;
  };
  const exportHandler = () => false;
  const remove = () => {
    if (removed) return;
    const stillOwned = owners.get(mask) === lease;
    removed = true;
    pending = false;
    for (const off of listeners) off();
    section.remove();
    if (!stillOwned) return;
    owners.delete(mask);
    const ownedFocus = mask.contains(document.activeElement);
    for (const [button, style] of controlStyles) Object.assign(button.style, style);
    restoreButton(nodes.返回按钮, returnState, leaveHandler);
    restoreButton(nodes.导出存档按钮, exportState, exportHandler);
    restoreButton(continueButton, continueState, consentHandler);
    if (!existingContinue) continueButton.remove();
    mask.classList.remove('显示');
    mask.style.display = 'none';
    mask.style.overflowY = oldMaskOverflow;
    Object.assign(panel.style, oldPanelStyle);
    Object.assign(actions.style, oldActionStyle);
    for (const [key, value] of attributes) {
      if (value === null) panel.removeAttribute(key);
      else panel.setAttribute(key, value);
    }
    if (ownedFocus && previousFocus?.isConnected) previousFocus.focus?.({ preventScroll: true });
  };
  lease.remove = remove;
  owners.set(mask, lease);
  const on = (name, listener, options) => {
    mask.addEventListener(name, listener, options);
    listeners.push(() => mask.removeEventListener(name, listener, options));
  };
  try {
    section.className = '联机结算确认';
    Object.assign(section.style, { marginTop: '12px', overflowWrap: 'anywhere' });
    tally.setAttribute('aria-live', 'polite');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    Object.assign(members.style, { maxHeight: '144px', overflowY: 'auto', paddingLeft: '24px' });
    for (const member of data.participants) {
      const row = document.createElement('li');
      row.textContent = defeat
        ? `${member.id}：冒险结束`
        : `${member.id}：${member.accepted ? '已同意' : '未同意'}${member.available ? ' · 可确认' : ' · 离线或暂不可用'}`;
      members.appendChild(row);
    }
    saveNote.textContent = '联机进度由服务器保存，不能导出为离线关卡存档。';
    section.append(tally, status, members, saveNote);
    panel.insertBefore(section, actions);
    continueButton.id = '结算继续探索按钮';
    continueButton.type = 'button';
    continueButton.className = '菜单按钮';
    if (!existingContinue) actions.appendChild(continueButton);
    Object.assign(actions.style, {
      display: 'flex',
      flexWrap: 'wrap',
      gap: '12px',
      justifyContent: 'center',
    });
    for (const [button] of controlStyles)
      Object.assign(button.style, {
        flex: '1 1 160px',
        minWidth: '0',
        maxWidth: '100%',
        minHeight: '44px',
        padding: '10px 14px',
        whiteSpace: 'normal',
        overflowWrap: 'anywhere',
      });
    nodes.返回按钮.textContent = '离开房间';
    nodes.返回按钮.onclick = leaveHandler;
    nodes.导出存档按钮.onclick = exportHandler;
    nodes.导出存档按钮.disabled = true;
    nodes.导出存档按钮.title = saveNote.textContent;
    continueButton.onclick = consentHandler;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('tabindex', '-1');
    panel.style.maxHeight = 'calc(100vh - 32px)';
    panel.style.overflowY = 'auto';
    mask.style.overflowY = 'auto';
    // Only numeric host statistics and fixed glyphs reach the legacy statistics HTML primitive.
    renderEndingStatistics(nodes.统计容器, statisticsRows(data.statistics), capabilities);
    if (defeat && data.floor !== 15) renderHardcoreEnding(nodes, data.reason, () => data.floor);
    else
      renderRatedEnding(
        nodes,
        {
          标题: data.rating.title,
          评级: data.rating.grade,
          颜色类: data.rating.colorClass,
          结束语: data.rating.comment,
        },
        () => data.voucher ?? '',
      );
    if (data.voucher === null) nodes.凭证码元素.parentElement.style.display = 'none';
    nodes.粒子容器.textContent = '';
    on('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!event.repeat && !pending) {
          error = defeat
            ? '请通过离开房间按钮退出；结算结果由服务器决定。'
            : '请通过按钮同意、撤回或离开；结果由服务器决定。';
          refresh();
        }
      } else if (event.key === 'Tab') {
        event.preventDefault();
        const controls = availableControls(),
          index = controls.indexOf(document.activeElement);
        const next =
          index < 0 ? (event.shiftKey ? controls.length - 1 : 0) : index + (event.shiftKey ? -1 : 1);
        if (controls.length)
          controls[(next + controls.length) % controls.length].focus?.({ preventScroll: true });
        else panel.focus?.({ preventScroll: true });
      } else if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
    });
    const stop = (event) => event.stopPropagation();
    for (const name of ['keyup', 'click', 'dblclick', 'pointerdown', 'pointerup', 'wheel']) on(name, stop);
    for (const name of ['touchstart', 'touchmove', 'touchend']) on(name, stop, { passive: true });
    refresh();
    // The original reveal primitive is retained without particles, timers or gameplay PRNG.
    revealEndingPanel(
      nodes,
      {
        generateParticles() {},
        requestAnimationFrame(callback) {
          if (live()) callback();
        },
      },
      defeat,
    );
    (availableControls()[0] ?? panel).focus?.({ preventScroll: true });
  } catch (failure) {
    remove();
    throw failure;
  }
  return {
    pending(value) {
      if (!owned() || typeof value !== 'boolean') return false;
      pending = value;
      error = '';
      return refresh();
    },
    error(message) {
      if (!owned()) return false;
      error = typeof message === 'string' ? message : '暂时无法确认，请等待最新服务器状态。';
      return refresh();
    },
    remove,
  };
}
