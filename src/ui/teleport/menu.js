export function openTeleportMenu(actor, ports) {
  const overlay = ports.getDocument().getElementById('传送点遮罩');
  const menu = ports.getDocument().getElementById('传送点菜单');
  const listContainer = ports.getDocument().getElementById('传送点列表容器');

  listContainer.innerHTML = '';
  const header = menu.querySelector('.重铸弹窗-header');
  let saveButton = header.querySelector('#保存当前传送点按钮');
  if (!saveButton) {
    saveButton = ports.getDocument().createElement('button');
    saveButton.textContent = '保存';
    saveButton.className = '菜单操作按钮 传送菜单按钮-保存';
    saveButton.id = '保存当前传送点按钮';
    const closeButton = header.querySelector('.关闭按钮');
    if (closeButton) {
      header.insertBefore(saveButton, closeButton);
    } else {
      header.appendChild(saveButton);
    }
  }
  // The same page may switch between local and native play. Retain the original button,
  // but bind its current owner on every open rather than retaining a retired menu's ports.
  saveButton.onclick = (event) => {
    event.stopPropagation();
    ports.savePoint();
    listContainer.innerHTML = '';
    ports.refreshMenu();
  };
  ports.refreshMenu();

  overlay.style.display = 'block';
  menu.style.opacity = 0;
  menu.style.transform = 'translate(-50%, -50%) scale(0.9)';
  ports.requestAnimationFrame.call(void 0, () => {
    menu.style.transition = 'opacity 0.3s ease, transform 0.3s cubic-bezier(0.68, -0.55, 0.27, 1.55)';
    menu.style.opacity = 1;
    menu.style.transform = 'translate(-50%, -50%) scale(1)';
  });
  if (typeof ports.lockInput === 'function') ports.lockInput();
  else actor.attributes.允许移动 += 1;
}

export function refreshTeleportMenu(ports) {
  const overlay = ports.getDocument().getElementById('传送点遮罩');
  const menu = ports.getDocument().getElementById('传送点菜单');
  const listContainer = ports.getDocument().getElementById('传送点列表容器');
  listContainer.innerHTML = '';
  if (ports.commandLineMode) {
    listContainer.style.display = 'block';
    listContainer.innerHTML = '--- 传送点列表 ---\n';
    if (ports.teleportPoints.length === 0) {
      listContainer.innerHTML += '无已保存的传送点。\n';
    } else {
      ports.teleportPoints.forEach((point, index) => {
        const entryElement = ports.getDocument().createElement('div');
        entryElement.className = '命令行条目';
        entryElement.innerHTML = `[${index + 1}] ${point.名称} <a href="#" data-action="teleport" data-id="${point.id}">[传送]</a> <a href="#" data-action="delete" data-id="${point.id}">[删除]</a>`;
        entryElement.querySelector('a[data-action="teleport"]').onclick = (event) => {
          event.preventDefault();
          ports.executePoint(point.id);
        };
        entryElement.querySelector('a[data-action="delete"]').onclick = (event) => {
          event.preventDefault();
          ports.deletePoint(point.id);
          ports.refreshMenu();
        };
        listContainer.appendChild(entryElement);
      });
    }
    const saveButton = ports.getDocument().createElement('a');
    saveButton.href = '#';
    saveButton.textContent = '[保存当前位置]';
    saveButton.onclick = (event) => {
      event.preventDefault();
      ports.savePoint();
      ports.refreshMenu();
    };
    listContainer.appendChild(saveButton);
    return;
  }
  if (ports.teleportPoints.length === 0) {
    listContainer.innerHTML = "<p style='text-align: center; color: #888;'>没有已保存的传送点。</p>";
  } else {
    ports.teleportPoints.forEach((point) => {
      const entryElement = ports.getDocument().createElement('div');
      entryElement.className = '重铸物品';
      entryElement.style.display = 'flex';
      entryElement.style.justifyContent = 'space-between';
      entryElement.style.alignItems = 'center';
      entryElement.style.padding = '10px 15px';

      const nameElement = ports.getDocument().createElement('span');
      nameElement.textContent = `${point.名称}`;
      nameElement.style.flexGrow = '1';
      nameElement.style.marginRight = '10px';

      const actions = ports.getDocument().createElement('div');
      actions.style.display = 'flex';
      actions.style.gap = '8px';

      const teleportButton = ports.getDocument().createElement('button');
      teleportButton.innerHTML = '传送';
      teleportButton.className = '菜单操作按钮 传送菜单按钮-传送';
      teleportButton.onclick = (event) => {
        event.stopPropagation();
        ports.executePoint(point.id);
      };

      const deleteButton = ports.getDocument().createElement('button');
      deleteButton.innerHTML = '删除';
      deleteButton.className = '菜单操作按钮 传送菜单按钮-删除';
      deleteButton.onclick = (event) => {
        event.stopPropagation();
        ports.deletePoint(point.id);
        listContainer.innerHTML = '';
        ports.refreshMenu();
      };

      actions.appendChild(teleportButton);
      actions.appendChild(deleteButton);
      entryElement.appendChild(nameElement);
      entryElement.appendChild(actions);
      listContainer.appendChild(entryElement);
    });
  }
}

export function closeTeleportMenu(actor, ports) {
  const overlay = ports.getDocument().getElementById('传送点遮罩');
  const menu = ports.getDocument().getElementById('传送点菜单');
  menu.style.transition = 'opacity 0.3s ease, transform 0.3s cubic-bezier(0.68, -0.55, 0.27, 1.55)';
  menu.style.opacity = 0;
  menu.style.transform = 'translate(-50%, -50%) scale(0.9)';
  ports.setTimeout.call(
    void 0,
    () => {
      overlay.style.display = 'none';
      if (typeof ports.unlockInput === 'function') ports.unlockInput();
      else {
        actor.attributes.允许移动--;
        actor.attributes.允许移动 = Math.max(0, actor.attributes.允许移动);
      }
    },
    300,
  );
}
