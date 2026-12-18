import { retireSettingsWindowView, isSettingsWindowViewCurrent } from './window-lifecycle.js';

export function getSettingsButtonElement(document) {
  return document.getElementById('设置按钮_主菜单');
}

export function getSettingsCloseButtonElement(document) {
  return document.getElementById('关闭设置窗口按钮');
}

export function getSettingsSaveButtonElement(document) {
  return document.getElementById('保存设置按钮');
}

export function applyGameSettingsLayout(document, getSettings) {
  document.body.classList.toggle('手机模式启用', getSettings().手机模式);
  document.body.classList.toggle('方向键隐藏', !getSettings().显示方向键);
  document.querySelectorAll('.directional-btn').forEach((button) => {
    button.style.width = `${getSettings().方向键大小}vmin`;
    button.style.height = `${getSettings().方向键大小}vmin`;
    button.style.borderRadius = `${getSettings().方向键大小 / 4}vmin`;
    button.style.fontSize = `${getSettings().方向键大小 / 3}vmin`;
  });

  const minimapContainer = document.getElementById('小地图容器');
  const minimap = document.getElementById('小地图');
  if (getSettings().小地图大小 > 0) {
    minimapContainer.style.display = 'block';
    minimap.style.width = `${getSettings().小地图大小}px`;
    minimap.style.height = `${getSettings().小地图大小}px`;
  } else {
    minimapContainer.style.display = 'none';
  }
}

export function setCommandLineClass(document, enabled) {
  document.body.classList.toggle('命令行风格', enabled);
}

export function renderHudToggleIcon(document, mode, icons) {
  document.getElementById('hudToggle').textContent = icons[mode];
}

export function selectLocalEmojiStyle(document) {
  document.getElementById('emoji样式选择').value = 'local';
}

export function createSettingsFormView(document) {
  return {
    getHotkeyInputs: () => document.querySelectorAll('.热键输入'),
    getValue: (id) => document.getElementById(id).value,
    isActive: (id) => document.getElementById(id).classList.contains('active'),
  };
}

export function renderBackpackControlIcons(document, getIconMap, getIconHTML) {
  document.querySelector('#背包按钮').innerHTML = getIconHTML(getIconMap().背包按钮);
  document.querySelector('#互动按钮').innerHTML = getIconHTML(getIconMap().互动按钮);
}

export function closeSettingsWindowView(document, getSettings, platform, selectedOverlay = null) {
  document.querySelectorAll('.热键输入.capturing').forEach((input) => {
    input.value = getSettings().热键绑定[input.dataset.action];
    input.classList.remove('capturing');
  });
  const overlay = selectedOverlay ?? document.getElementById('设置窗口遮罩');
  const generation = retireSettingsWindowView(overlay);
  overlay.classList.remove('显示');
  platform.setTimeout.call(
    void 0,
    () => {
      if (!isSettingsWindowViewCurrent(overlay, generation) || overlay.classList.contains('显示')) return;
      overlay.style.display = 'none';
    },
    300,
  );
}
