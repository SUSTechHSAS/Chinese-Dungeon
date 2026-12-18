import { resetModeMenuButtons } from './mode-menu.js';

export function getMainMenuElement(document, id) {
  return document.getElementById(id);
}

export function createMainMenuDomPorts(getDocument) {
  return {
    getBody: () => getDocument().body,
    getById: (id) => getDocument().getElementById(id),
    querySelectorAll: (selector) => getDocument().querySelectorAll(selector),
  };
}

export function prepareMainMenuView(dom) {
  const body = dom.getBody();
  body.classList.remove('游戏进行中', '地图编辑器模式', '编辑器游玩模式', '初始化');
  const menu = dom.getMainMenu();
  menu.style.display = 'flex';
  menu.style.pointerEvents = 'auto';
  dom.getById('编辑器工具栏').style.display = 'none';
  dom.getById('笔刷工具容器').style.display = 'none';
  dom.getById('扳手工具菜单').style.display = 'none';
  dom.getById('返回编辑器按钮').style.display = 'none';

  const deathMask = dom.getById('死亡遮罩');
  if (deathMask) deathMask.remove();
  return menu;
}

export function hideMainMenuContainer(dom) {
  dom.getMainMenu().style.display = 'none';
}

export function markGameInProgress(dom) {
  dom.getBody().classList.add('游戏进行中');
}

export function prepareModeMenuView(dom) {
  dom.getMainMenu().style.display = 'none';
  const menu = dom.getModeMenu();
  menu.style.display = 'flex';
  return menu;
}

export function renderModeMenuFallback(dom, menu) {
  menu.style.opacity = '1';
  menu.style.pointerEvents = 'auto';
  dom.getById('游戏模式标题').style.opacity = '1';
  dom.getById('游戏模式标题').style.transform = 'translateY(0px)';
  resetModeMenuButtons(dom);
}

export function hideModeMenuView(menu) {
  menu.style.display = 'none';
}
