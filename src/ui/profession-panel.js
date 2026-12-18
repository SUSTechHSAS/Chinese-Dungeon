/**
 * Own the profession-selection panel over explicit UI ports.
 * Runtime state and legacy rule lookup are supplied by the application adapter.
 */
const panels = new WeakMap();

export function showProfessionSelectionPanel(ports, options = {}) {
  const document = ports.document;
  const overlay = document.getElementById('职业选择遮罩');
  const windowElement = document.getElementById('职业选择窗口');
  const optionsContainer = document.getElementById('职业选项容器');
  const seedInput = document.getElementById('游戏种子输入');
  const startButton = document.getElementById('开始游戏自定义按钮');
  const backButton = document.getElementById('返回模式选择按钮');
  const dailyButton = document.getElementById('每日挑战按钮');

  panels.get(overlay)?.remove();
  const gsap = ports.optionalGlobal('gsap');
  gsap?.killTweensOf?.([overlay, windowElement]);
  const timers = new Set(),
    listeners = [];
  let alive = true,
    busy = false,
    restore = () => {};
  const view = {
    release() {
      if (!alive) return;
      alive = false;
      for (const timer of timers) ports.clearTimeout?.call(undefined, timer);
      for (const stop of listeners) if (typeof stop === 'function') stop();
      if (optionsContainer.style.pointerEvents === 'none') optionsContainer.style.pointerEvents = 'auto';
      if (panels.get(overlay) === view) {
        panels.delete(overlay);
        restore();
      }
    },
    remove() {
      if (panels.get(overlay) !== view) return;
      gsap?.killTweensOf?.([overlay, windowElement]);
      view.release();
      overlay.style.display = 'none';
      overlay.style.pointerEvents = 'none';
    },
    hide: () => hideProfessionSelectionPanel(ports),
  };
  panels.set(overlay, view);
  const schedule = (callback, delay) => {
    let timer;
    timer = ports.setTimeout.call(
      undefined,
      () => {
        timers.delete(timer);
        if (alive) callback();
      },
      delay,
    );
    timers.add(timer);
    return timer;
  };
  const on = (element, type, callback, eventOptions) =>
    listeners.push(ports.on(element, type, (...args) => alive && callback(...args), eventOptions));

  if (options.onConfirm) {
    const seedSettings = document.getElementById('职业种子设置');
    const heading = windowElement.querySelector('h3');
    const previous = {
      seedDisplay: seedSettings.style.display,
      zIndex: overlay.style.zIndex,
      backText: backButton.textContent,
      startText: startButton.textContent,
      heading: heading.textContent,
    };
    seedSettings.style.display = 'none';
    overlay.style.zIndex = '21000';
    heading.textContent = '选择你的职业 · 在当前存档中固定';
    backButton.textContent = '取消连接';
    restore = () => {
      seedSettings.style.display = previous.seedDisplay;
      overlay.style.zIndex = previous.zIndex;
      backButton.textContent = previous.backText;
      startButton.textContent = previous.startText;
      heading.textContent = previous.heading;
      startButton.disabled = false;
    };
    on(overlay, 'keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        options.onCancel?.();
      }
      if (event.key === 'Tab') {
        const focusable = [...optionsContainer.querySelectorAll('button'), backButton, startButton].filter(
          (button) => !button.disabled,
        );
        const index = focusable.indexOf(document.activeElement);
        event.preventDefault();
        focusable[(index + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length].focus();
      }
    });
    on(overlay, 'keyup', (event) => event.stopPropagation());
  }

  ports.hideModeSelection();

  seedInput.value = '';
  let selectedProfession = '战士';
  let clickedButton = null;

  const professionList = {
    战士: { icon: ports.iconMap.战士, description: '攻守兼备，勇往直前' },
    法师: { icon: ports.iconMap.法师, description: '掌控元素，智慧超群' },
    忍者: { icon: ports.iconMap.忍者, description: '身法迅捷，一击致命' },
    游侠: { icon: ports.iconMap.游侠, description: '百步穿杨，洞察先机' },
    甲兵: { icon: ports.iconMap.甲兵, description: '信仰坚定，步伐如铁' },
    死灵: { icon: ports.iconMap.死灵, description: '驱使亡灵，玩弄生死' },
  };

  optionsContainer.innerHTML = '';
  Object.entries(professionList).forEach(([name, data]) => {
    const button = document.createElement('button');
    button.className = '职业按钮';
    button.dataset.职业 = name;
    button.innerHTML = `<span class="职业图标">${data.icon}</span><span class="职业名称">${name}</span><small style="display: block; color: #888; margin-top: 5px;">${data.description}</small>`;
    optionsContainer.appendChild(button);
  });

  const professionButtons = optionsContainer.querySelectorAll('.职业按钮');

  function updateSelectedState() {
    if (!alive || busy) return;
    const containerCenter = optionsContainer.offsetWidth / 2;
    let nearestButton = null;
    let minimumDistance = Infinity;

    professionButtons.forEach((button) => {
      const buttonCenter = button.offsetLeft - optionsContainer.scrollLeft + button.offsetWidth / 2;
      const distance = Math.abs(containerCenter - buttonCenter);

      if (distance < minimumDistance) {
        minimumDistance = distance;
        nearestButton = button;
      }
    });

    // A click owns the selection until a scroll settles on it. A scroll already in flight when the
    // button was clicked (a swipe, or the browser bringing the button into view) ends on a
    // neighbour, and its late scrollend or the 150ms timer re-derived the wrong profession.
    if (clickedButton) {
      if (nearestButton !== clickedButton) return;
      clickedButton = null;
    }
    if (nearestButton) {
      professionButtons.forEach((button) => button.classList.remove('active'));
      nearestButton.classList.add('active');
      selectedProfession = nearestButton.dataset.职业;
    }
  }
  on(optionsContainer, 'scrollend', updateSelectedState);
  // A new scroll gesture hands the selection back to the scroll position.
  for (const type of ['pointerdown', 'wheel', 'touchstart', 'keydown'])
    on(optionsContainer, type, () => (clickedButton = null), { passive: true });
  let scrollTimeout = null;

  on(
    optionsContainer,
    'scroll',
    () => {
      optionsContainer.style.pointerEvents = 'none';
      ports.clearTimeout.call(void 0, scrollTimeout);
      scrollTimeout = schedule(() => {
        optionsContainer.style.pointerEvents = 'auto';
      }, 150);
    },
    { passive: true },
  );

  professionButtons.forEach((button) => {
    button.onclick = () => {
      if (!alive || busy) return;
      clickedButton = button;
      professionButtons.forEach((other) => other.classList.remove('active'));
      button.classList.add('active');
      selectedProfession = button.dataset.职业;
      const containerWidth = optionsContainer.offsetWidth;
      const buttonWidth = button.offsetWidth;
      const targetScrollPosition = button.offsetLeft - containerWidth / 2 + buttonWidth / 2;

      optionsContainer.scrollTo({
        left: targetScrollPosition,
        duration: 2,
        behavior: 'smooth',
      });
      schedule(() => {
        updateSelectedState();
      }, 150);
    };
  });

  dailyButton.onclick = () => {
    const today = new ports.Date();
    const year = today.getFullYear();
    const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const day = today.getDate().toString().padStart(2, '0');
    const dateSeed = `${year}-${month}-${day}`;
    seedInput.value = dateSeed;
    if (typeof ports.optionalGlobal('gsap') !== 'undefined') {
      ports.globals.gsap.fromTo(
        seedInput,
        { scale: 1.1, boxShadow: '0 0 15px rgba(76, 175, 80, 0.6)' },
        { scale: 1, boxShadow: '0 0 0 rgba(76, 175, 80, 0)', duration: 0.5, ease: 'elastic.out(1, 0.5)' },
      );
    }
  };

  startButton.onclick = () => {
    if (!alive || busy) return;
    if (options.onConfirm) {
      busy = true;
      startButton.disabled = true;
      professionButtons.forEach((button) => {
        button.disabled = true;
      });
      startButton.textContent = '正在创建角色…';
      if (options.onConfirm(selectedProfession) === false) {
        busy = false;
        startButton.disabled = false;
        professionButtons.forEach((button) => {
          button.disabled = false;
        });
        startButton.textContent = '连接中断，请重试';
      }
      return;
    }
    const seed = seedInput.value.trim();
    ports.hideProfession(() => ports.startGame(seed, selectedProfession));
  };

  backButton.onclick = () => {
    if (!alive) return;
    if (options.onCancel) return options.onCancel();
    ports.hideProfession(ports.getShowCustomGame());
  };

  overlay.style.display = 'flex';

  if (typeof ports.optionalGlobal('gsap') !== 'undefined') {
    ports.globals.gsap.fromTo(overlay, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: 'power2.out' });

    ports.globals.gsap.fromTo(
      windowElement,
      {
        y: '50vh',
        autoAlpha: 0,
        scale: 0.95,
        duration: 0.1,
      },
      {
        y: '0vh',
        autoAlpha: 1,
        scale: 1,
        duration: 0.5,
        ease: 'power2.out',
        onStart: () => {
          if (!alive) return;
          overlay.style.pointerEvents = 'auto';
          windowElement.style.visibility = 'visible';
          windowElement.style.transform = '';
          updateSelectedState();
        },
        onComplete: () => {
          if (!alive) return;
          windowElement.style.transform = '';
        },
      },
    );
  } else {
    windowElement.style.top = '50%';
    windowElement.style.left = '50%';
    windowElement.style.transform = 'translate(-50%, -50%) scale(1)';
    windowElement.style.opacity = '1';
    windowElement.style.visibility = 'visible';
    overlay.style.opacity = '1';
    overlay.style.pointerEvents = 'auto';
    updateSelectedState();
  }
  if (options.onConfirm) startButton.focus();
  return view;
}

export function hideProfessionSelectionPanel(ports, callback) {
  const document = ports.document;
  const overlay = document.getElementById('职业选择遮罩');
  const windowElement = document.getElementById('职业选择窗口');
  const view = panels.get(overlay);
  const current = () => panels.get(overlay) === view;
  ports.optionalGlobal('gsap')?.killTweensOf?.([overlay, windowElement]);

  overlay.style.pointerEvents = 'none';

  if (typeof ports.optionalGlobal('gsap') !== 'undefined') {
    ports.globals.gsap.to(windowElement, {
      y: '15vh',
      scale: 0.95,
      autoAlpha: 0,
      duration: 0.3,
      ease: 'power2.in',
    });
    ports.globals.gsap.to(overlay, {
      autoAlpha: 0,
      duration: 0.2,
      ease: 'power2.in',
      onComplete: () => {
        if (!current()) return;
        overlay.style.display = 'none';
        view?.release();
        if (typeof callback === 'function') callback();
      },
    });
  } else {
    windowElement.style.transform = 'translate(-50%, -50%) scale(0.95)';
    windowElement.style.opacity = '0';
    windowElement.style.visibility = 'hidden';
    overlay.style.opacity = '0';
    ports.setTimeout.call(
      void 0,
      () => {
        if (!current()) return;
        overlay.style.display = 'none';
        view?.release();
        if (typeof callback === 'function') callback();
      },
      300,
    );
  }
}
