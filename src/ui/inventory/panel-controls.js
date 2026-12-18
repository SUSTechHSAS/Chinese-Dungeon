export function getLogToggleButton(document) {
  return document.querySelector('#设置菜单 button:nth-child(1)');
}

export function getLogPanelElement(document) {
  return document.querySelector('.日志面板');
}

export function getSettingsMenuElement(document) {
  return document.getElementById('设置菜单');
}

export function isSettingsMenuVisible(menu) {
  return menu.classList.contains('显示');
}

export function renderLogPanelVisibility(panel, button, visible) {
  if (visible) {
    panel.classList.add('可见');
    button.textContent = '关闭日志界面';
  } else {
    panel.classList.remove('可见');
    button.textContent = '打开日志界面';
  }
}
