/** Own workshop-browser element lookup while keeping the runtime document live. */
export function createWorkshopBrowserElementPorts(getDocument) {
  return {
    getElementById: (id) => getDocument().getElementById(id),
  };
}

export function showWorkshopBrowser(ports) {
  ports.hideModeMenu();
  const browser = ports.getElementById('创意关卡浏览器');
  const returnButton = ports.getElementById('返回游戏模式选择按钮');
  const title = browser.querySelector('h2');
  const uploadArea = ports.getElementById('上传区域');
  const searchArea = ports.getElementById('搜索与列表区域');
  if (!ports.hasGsap()) {
    ports.getRefreshList().call(void 0);
    return;
  }

  const timeline = ports.getGsap().timeline({ onComplete: ports.getRefreshList() });

  ports.getGsap().set(browser, { autoAlpha: 0 });
  ports.getGsap().set(returnButton, { autoAlpha: 0, scale: 0.8 });
  ports.getGsap().set(title, { autoAlpha: 0, y: -30 });
  ports.getGsap().set([uploadArea, searchArea], { autoAlpha: 0, y: 30 });

  timeline
    .to(browser, {
      autoAlpha: 1,
      duration: 0.4,
      ease: 'power2.inOut',
      onStart: () => {
        browser.style.display = 'flex';
      },
    })
    .to(
      returnButton,
      {
        autoAlpha: 1,
        scale: 1,
        duration: 0.5,
        ease: 'back.out(1.7)',
      },
      '-=0.2',
    )
    .to(
      title,
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.6,
        ease: 'power2.out',
      },
      '<',
    )
    .to(
      [uploadArea, searchArea],
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.5,
        stagger: 0.1,
        ease: 'power2.out',
      },
      '-=0.4',
    );
}

export function hideWorkshopBrowser(ports) {
  const browser = ports.getElementById('创意关卡浏览器');
  const returnButton = ports.getElementById('返回游戏模式选择按钮');
  const title = browser.querySelector('h2');
  const uploadArea = ports.getElementById('上传区域');
  const searchArea = ports.getElementById('搜索与列表区域');
  if (!ports.hasGsap()) {
    browser.style.display = 'none';
    ports.showModeMenu();
    return;
  }

  ports.getGsap().to([returnButton, title, uploadArea, searchArea], {
    autoAlpha: 0,
    y: 15,
    duration: 0.1,
    ease: 'power2.in',
  });

  ports.getGsap().to(browser, {
    autoAlpha: 0,
    duration: 0.2,
    ease: 'power2.in',
    onComplete: () => {
      browser.style.display = 'none';
      ports.showModeMenu();
    },
  });
}
