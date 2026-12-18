export function readWorkshopSearchKeyword(document) {
  return document.getElementById('搜索关卡输入').value;
}

/** Own workshop-list element lookup while resolving the current document per access. */
export function createWorkshopLevelListElementPorts(getDocument) {
  return {
    getKeyword: () => readWorkshopSearchKeyword(getDocument()),
    getListElement: () => getDocument().getElementById('关卡列表'),
    createElement: (tag) => getDocument().createElement(tag),
  };
}

export async function refreshWorkshopLevelList(ports) {
  const keyword = ports.getKeyword();
  const listElement = ports.getListElement();
  listElement.innerHTML = '<li>正在加载...</li>';

  try {
    const levels = keyword ? await ports.search({ keyword }) : await ports.getLevelList();
    listElement.innerHTML = '';

    if (levels && levels.length > 0) {
      levels.forEach((level) => {
        const decodedTitle = ports.decode(level.title || '');
        const decodedAuthor = ports.decode(level.author || '');
        const playCount = level.play_count || 0;
        const likes = level.likes || 0;
        const clearances = level.clearances || 0;

        const listItem = ports.createElement('li');
        listItem.style.cssText =
          'background: rgba(255,255,255,0.08); padding: 15px; border-radius: 6px; margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center; cursor: pointer;';
        ports.on(listItem, 'click', () => ports.showDetails(level));

        const contentDiv = ports.createElement('div');
        const titleElement = ports.createElement('b');
        titleElement.style.cssText = 'font-size: 1.2em; color: #fff;';
        titleElement.textContent = decodedTitle;

        const statsDiv = ports.createElement('div');
        statsDiv.style.cssText =
          'display: flex; align-items: center; gap: 15px; margin-top: 5px; flex-wrap: wrap;';

        const authorSpan = ports.createElement('span');
        authorSpan.style.cssText = 'color: #aaa; font-size: 0.9em;';
        authorSpan.textContent = `by ${decodedAuthor || '匿名作者'}`;

        const playSpan = ports.createElement('span');
        playSpan.style.cssText = 'color: #4caf50; font-size: 0.9em;';
        playSpan.textContent = `👁️ ${playCount}`;

        const likeSpan = ports.createElement('span');
        likeSpan.style.cssText = 'color: #66bb6a; font-size: 0.9em;';
        likeSpan.textContent = `👍 ${likes}`;

        const clearanceSpan = ports.createElement('span');
        clearanceSpan.style.cssText = 'color: #ffd700; font-size: 0.9em;';
        clearanceSpan.textContent = `🏆 ${clearances}`;

        statsDiv.appendChild(authorSpan);
        statsDiv.appendChild(playSpan);
        statsDiv.appendChild(likeSpan);
        statsDiv.appendChild(clearanceSpan);

        contentDiv.appendChild(titleElement);
        contentDiv.appendChild(statsDiv);

        const arrowSpan = ports.createElement('span');
        arrowSpan.style.cssText = 'font-size: 1.5em; color: #666;';
        arrowSpan.textContent = '>';

        listItem.appendChild(contentDiv);
        listItem.appendChild(arrowSpan);
        listElement.appendChild(listItem);
      });

      if (!ports.hasGsap()) return;
      ports
        .getGsap()
        .fromTo(
          listElement.children,
          { autoAlpha: 0, y: 20 },
          { autoAlpha: 1, y: 0, duration: 0.4, stagger: 0.05, ease: 'power2.out' },
        );
    } else {
      listElement.innerHTML =
        '<li style="text-align: center; color: #888; padding: 20px;">没有找到关卡。</li>';
    }
  } catch (error) {
    ports.console.error('获取关卡列表失败:', error);
    listElement.innerHTML =
      '<li style="text-align: center; color: #888; padding: 20px;">加载失败，请检查网络并刷新。</li>';
  }
}
