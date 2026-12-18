/** Render the three upgrade cards and delegate selection to the application layer. */
const fading = new WeakMap();

function finishPreviousFade(overlay) {
  fading.get(overlay)?.();
}

/** Retire input immediately, but leave the painted overlay alive for its CSS fade. */
export function fadeUpgradeOverlay(overlay, finish = () => {}, schedule = null) {
  if (fading.has(overlay)) return;
  if (overlay.classList.contains?.('显示') !== true) {
    finish();
    overlay.style.display = 'none';
    return;
  }
  const complete = () => {
    if (fading.get(overlay) !== complete) return;
    fading.delete(overlay);
    finish();
    overlay.style.display = 'none';
  };
  fading.set(overlay, complete);
  overlay.classList.remove('显示');
  const window = overlay.ownerDocument?.defaultView;
  (schedule ?? ((callback, delay) => window.setTimeout(callback, delay)))(complete, 400);
}

function createTalentCard(document, { icon, name, description, rarity }) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = '天赋卡片';
  const grade = ['普通', '稀有', '史诗', '传说'].includes(rarity) ? rarity : '普通';
  for (const [className, value] of [
    ['天赋图标', icon],
    ['天赋名称', name],
    ['天赋描述', description],
    ['天赋稀有度 稀有度-' + grade, rarity],
  ]) {
    const node = document.createElement('span');
    node.className = className;
    node.textContent = value;
    card.appendChild(node);
  }
  return card;
}

export function renderUpgradeChoices(document, talents, onSelect) {
  const overlay = document.getElementById('升级选择遮罩');
  finishPreviousFade(overlay);
  const container = document.getElementById('天赋卡片容器');
  container.innerHTML = '';

  talents.forEach((talent) => {
    const card = createTalentCard(document, {
      icon: talent.图标,
      name: talent.名称,
      description: talent.描述,
      rarity: talent.稀有度,
    });
    card.onclick = () => onSelect(talent, { overlay, container });
    container.appendChild(card);
  });

  return { overlay, container };
}

export function showUpgradeOverlay(view, requestAnimationFrame, receiver = undefined) {
  const { overlay } = view;
  overlay.style.display = 'flex';
  requestAnimationFrame.call(receiver, () => overlay.classList.add('显示'));
  return overlay;
}

export function showUpgradeWaiting(container) {
  container.innerHTML = '<p style="color:white; font-size:1.5em;">等待其他玩家...</p>';
}

export function closeUpgradeOverlay(overlay, schedule, receiver = undefined, resolve) {
  fadeUpgradeOverlay(
    overlay,
    () => resolve?.(),
    (callback, delay) => schedule.call(receiver, callback, delay),
  );
}

/** Authority-driven cards use text nodes and real buttons; rendering never awards a talent. */
export function createAuthorityUpgradeView(
  document,
  data,
  submit,
  requestFrame,
  schedule = globalThis.setTimeout,
) {
  const overlay = document.getElementById('升级选择遮罩'),
    container = document.getElementById('天赋卡片容器');
  if (!overlay || !container) throw new TypeError('Upgrade overlay is unavailable');
  finishPreviousFade(overlay);
  const previous = document.activeElement,
    savedStyle = overlay.getAttribute('style');
  const originalRole = overlay.getAttribute('role'),
    originalModal = overlay.getAttribute('aria-modal'),
    originalLabel = overlay.getAttribute('aria-label');
  const originalTabIndex = overlay.getAttribute('tabindex');
  const cards = [],
    status = document.createElement('p');
  let active = true,
    current = data,
    pending = false;
  container.replaceChildren();
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', data.title);
  overlay.tabIndex = -1;
  overlay.style.display = 'flex';
  status.setAttribute('role', 'status');
  for (const choice of data.choices) {
    const button = createTalentCard(document, choice);
    button.dataset.choiceId = choice.choiceId;
    button.onclick = () => {
      if (active && !pending && current.selected === null && submit(choice.choiceId) === false && active)
        status.textContent = '暂时无法提交，请重试。';
    };
    container.appendChild(button);
    cards.push(button);
  }
  overlay.appendChild(status);
  const refresh = () => {
    for (const card of cards) {
      card.disabled = pending || current.selected !== null;
      card.setAttribute('aria-pressed', String(card.dataset.choiceId === current.selected));
    }
    status.textContent =
      current.selected !== null
        ? `等待其他玩家（${current.remaining}）...`
        : pending
          ? '等待宿主确认...'
          : '请选择一个天赋';
    if (cards.every((card) => card.disabled)) overlay.focus();
  };
  const keydown = (event) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      refresh();
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      const available = cards.filter((card) => !card.disabled);
      if (!available.length) overlay.focus();
      else {
        const index = available.indexOf(document.activeElement);
        available[
          index < 0
            ? event.shiftKey
              ? available.length - 1
              : 0
            : (index + (event.shiftKey ? -1 : 1) + available.length) % available.length
        ].focus();
      }
    }
  };
  const keyup = (event) => event.stopPropagation();
  overlay.addEventListener('keydown', keydown);
  overlay.addEventListener('keyup', keyup);
  refresh();
  requestFrame(() => {
    if (active) {
      overlay.classList.add('显示');
      (cards.find((card) => !card.disabled) ?? overlay).focus();
    }
  });
  return {
    update(next) {
      if (!active) return;
      current = next;
      if (current.selected !== null) pending = false;
      refresh();
    },
    pending(value) {
      if (!active) return;
      pending = value;
      refresh();
    },
    remove({ immediate = false } = {}) {
      if (!active) return;
      active = false;
      overlay.removeEventListener('keydown', keydown);
      overlay.removeEventListener('keyup', keyup);
      const finish = () => {
        status.remove();
        container.replaceChildren();
        if (savedStyle === null) overlay.removeAttribute('style');
        else overlay.setAttribute('style', savedStyle);
        for (const [name, value] of [
          ['role', originalRole],
          ['aria-modal', originalModal],
          ['aria-label', originalLabel],
          ['tabindex', originalTabIndex],
        ]) {
          if (value === null) overlay.removeAttribute(name);
          else overlay.setAttribute(name, value);
        }
        overlay.classList.remove('显示');
        overlay.style.display = 'none';
      };
      for (const card of cards) {
        card.disabled = true;
        card.onclick = null;
      }
      if (immediate) finish();
      else fadeUpgradeOverlay(overlay, finish, schedule);
      if (previous?.isConnected) previous.focus();
    },
  };
}
