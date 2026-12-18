/** Own workshop-details element creation and lookup with live document semantics. */
export function createWorkshopDetailsElementPorts(getDocument) {
  return {
    getElementById: (id) => getDocument().getElementById(id),
    createElement: (tag) => getDocument().createElement(tag),
  };
}

export async function showWorkshopLevelDetails(level, ports) {
  const detailsPanel = ports.getElementById('关卡详情界面');
  const leftPanel = ports.getElementById('关卡详情_左侧');
  const rightPanel = ports.getElementById('关卡详情_右侧');
  const returnButton = ports.getElementById('返回浏览器按钮');
  if (ports.hasGsap()) {
    ports.getGsap().set(detailsPanel, { autoAlpha: 0 });
    ports.getGsap().set(leftPanel, { autoAlpha: 0, x: -50 });
    ports.getGsap().set(rightPanel, { autoAlpha: 0, x: 50 });
    ports.getGsap().set(returnButton, { autoAlpha: 0, y: 20 });

    const timeline = ports.getGsap().timeline();
    timeline
      .to(detailsPanel, {
        autoAlpha: 1,
        duration: 0.3,
        ease: 'power2.inOut',
        onStart: () => {
          detailsPanel.style.display = 'flex';
        },
      })
      .to(
        [leftPanel, rightPanel],
        {
          autoAlpha: 1,
          x: 0,
          duration: 0.6,
          stagger: 0.1,
          ease: 'power2.out',
        },
        '-=0.1',
      )
      .to(
        returnButton,
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.5,
          ease: 'power2.out',
        },
        '-=0.4',
      );
  }

  const minimapCanvas = ports.getElementById('详情_小地图');
  const minimapContext = minimapCanvas.getContext('2d');
  minimapContext.clearRect(0, 0, minimapCanvas.width, minimapCanvas.height);
  minimapContext.fillStyle = '#000';
  minimapContext.fillRect(0, 0, minimapCanvas.width, minimapCanvas.height);
  minimapContext.fillStyle = '#555';
  minimapContext.font = '20px Arial';
  minimapContext.textAlign = 'center';
  minimapContext.textBaseline = 'middle';
  minimapContext.fillText('加载中...', minimapCanvas.width / 2, minimapCanvas.height / 2);

  ports.getElementById('详情_标题').textContent = ports.decode(level.title || '无标题');
  ports.getElementById('详情_作者').textContent = `作者: ${ports.decode(level.author || '匿名')}`;
  ports.getElementById('详情_版本').textContent = `游戏版本: v${ports.decode(level.version || '未知')}`;
  ports.getElementById('详情_游玩次数').textContent = `👁️ ${level.play_count || 0}`;
  ports.getElementById('详情_通关次数').textContent = `🏆 ${level.clearances || 0}`;
  ports.getElementById('详情_赞').textContent = `👍 ${level.likes || 0}`;
  ports.getElementById('详情_踩').textContent = `👎 ${level.dislikes || 0}`;

  const buttonContainer = ports.getElementById('详情_操作按钮容器');
  buttonContainer.innerHTML = '';

  const createButton = (text, className, clickHandler) => {
    const button = ports.createElement('button');
    button.className = `菜单按钮 ${className}`;
    button.textContent = text;
    ports.on(button, 'click', clickHandler);
    return button;
  };

  const playButton = createButton('开始游玩', '', () => ports.play(level.file_url, level.id));

  const ratingContainer = ports.createElement('div');
  ratingContainer.style.cssText = 'display: flex; gap: 1rem; justify-content: center;';

  const likeButton = createButton('赞 👍', '', () => ports.vote(level.id, 'likes'));
  likeButton.style.cssText = 'flex-grow: 1; padding: 8px 16px; font-size: 1em; min-width: 120px;';

  const dislikeButton = createButton('踩 👎', '', () => ports.vote(level.id, 'dislikes'));
  dislikeButton.style.cssText = 'flex-grow: 1; padding: 8px 16px; font-size: 1em; min-width: 120px;';

  ratingContainer.appendChild(likeButton);
  ratingContainer.appendChild(dislikeButton);

  const deleteButton = createButton('删除关卡', '', () => ports.delete(level.id));
  deleteButton.style.background = 'rgba(200, 50, 50, 0.2)';
  deleteButton.style.borderColor = '#f44336';

  buttonContainer.appendChild(playButton);
  buttonContainer.appendChild(ratingContainer);
  buttonContainer.appendChild(deleteButton);

  try {
    await ports.loadPreview(level.file_url, level.id, '详情_小地图');
  } catch (error) {
    ports.console.error('加载小地图失败:', error);
    minimapContext.clearRect(0, 0, minimapCanvas.width, minimapCanvas.height);
    minimapContext.fillStyle = '#000';
    minimapContext.fillRect(0, 0, minimapCanvas.width, minimapCanvas.height);
    minimapContext.fillStyle = '#800';
    minimapContext.fillText('地图预览加载失败', minimapCanvas.width / 2, minimapCanvas.height / 2);
  }
}

export function hideWorkshopLevelDetails(ports) {
  const detailsPanel = ports.getElementById('关卡详情界面');
  const leftPanel = ports.getElementById('关卡详情_左侧');
  const rightPanel = ports.getElementById('关卡详情_右侧');
  const returnButton = ports.getElementById('返回浏览器按钮');
  if (!ports.hasGsap()) {
    detailsPanel.style.display = 'none';
    ports.clearCache();
    return;
  }

  ports.getGsap().to([leftPanel, rightPanel, returnButton], {
    autoAlpha: 0,
    y: 10,
    duration: 0.3,
    ease: 'power2.in',
  });

  ports.getGsap().to(detailsPanel, {
    autoAlpha: 0,
    duration: 0.4,
    ease: 'power2.in',
    onComplete: () => {
      detailsPanel.style.display = 'none';
      ports.clearCache();
    },
  });
}
