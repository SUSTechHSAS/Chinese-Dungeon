/** Project the tutorial catalog into the existing tutorial-menu DOM. */
export function createTutorialMenuElementPorts(getDocument) {
  return {
    getElementById: (id) => getDocument().getElementById(id),
    createElement: (tag) => getDocument().createElement(tag),
  };
}

export function showTutorialMenu(ports) {
  ports.hideModeMenu();
  const menu = ports.getElementById('教程选择菜单');
  const options = ports.getElementById('教程关卡选项');
  options.innerHTML = '';

  ports.getTutorials().forEach((tutorial) => {
    const card = ports.createElement('div');
    card.className = '教程卡片';
    card.innerHTML = `
			            <div class="教程卡片-标题">
			                <span class="教程卡片-图标">${tutorial.图标 || '🎓'}</span>
			                <h3>${tutorial.标题}</h3>
			            </div>
			            <p class="教程卡片-描述">${tutorial.描述}</p>
			        `;
    card.onclick = () => ports.startTutorial(tutorial.文件名);
    options.appendChild(card);
  });

  menu.style.display = 'flex';

  if (ports.hasGsap()) {
    ports
      .getGsap()
      .timeline()
      .to(menu, {
        autoAlpha: 1,
        duration: 0.3,
        ease: 'power2.out',
        onStart: () => (menu.style.pointerEvents = 'auto'),
      })
      .fromTo(
        '#教程选择标题',
        { autoAlpha: 0, y: -20 },
        { autoAlpha: 1, y: 0, duration: 0.4, ease: 'power2.out' },
        '-=0.1',
      )
      .fromTo(
        '#教程关卡选项 .教程卡片, #返回游戏模式选择按钮_教程',
        { autoAlpha: 0, y: 15 },
        { autoAlpha: 1, y: 0, duration: 0.3, stagger: 0.08, ease: 'power2.out' },
        '-=0.3',
      );
  } else {
    menu.style.opacity = '1';
    menu.style.pointerEvents = 'auto';
  }
}

export function hideTutorialMenu(ports, callback) {
  const menu = ports.getElementById('教程选择菜单');
  if (ports.hasGsap()) {
    ports.getGsap().to(menu, {
      autoAlpha: 0,
      duration: 0.3,
      ease: 'power2.in',
      onStart: () => (menu.style.pointerEvents = 'none'),
      onComplete: () => {
        menu.style.display = 'none';
        if (typeof callback === 'function') callback();
      },
    });
  } else {
    menu.style.opacity = '0';
    menu.style.pointerEvents = 'none';
    menu.style.display = 'none';
    if (typeof callback === 'function') callback();
  }
}
