import {
  beginSettingsWindowView,
  isSettingsWindowViewCurrent,
  registerSettingsWindowCleanup,
} from './window-lifecycle.js';

/**
 * Owns the DOM-only behavior for opening the game settings window.
 * Runtime state and legacy event helpers are supplied through explicit ports.
 */
export function openGameSettingsWindow(ports) {
  const document = ports.document;
  const getSettings = () => ports.settings;
  const overlay = document.getElementById('设置窗口遮罩');
  ports.onWindowOpen?.(overlay);
  const generation = beginSettingsWindowView(overlay);
  const current = () => isSettingsWindowViewCurrent(overlay, generation);
  overlay.style.display = 'flex';
  ports.requestAnimationFrame.call(void 0, () => {
    if (current()) overlay.classList.add('显示');
  });

  document.getElementById('方向键大小滑块').value = getSettings().方向键大小;
  document.getElementById('方向键大小值').textContent = `${getSettings().方向键大小}vmin`;
  document.getElementById('显示方向键切换').classList.toggle('active', getSettings().显示方向键);
  document.getElementById('手机模式切换').classList.toggle('active', getSettings().手机模式);
  document.getElementById('移动速度滑块').value = getSettings().移动速度;
  document.getElementById('移动速度值').textContent = `${getSettings().移动速度}ms`;
  document.getElementById('相机视野滑块').value = ports.cameraSize;
  document.getElementById('相机视野值').textContent = ports.cameraSize;
  document.getElementById('小地图大小滑块').value = getSettings().小地图大小;
  document.getElementById('命令行风格切换').classList.toggle('active', ports.commandLineMode);

  document.getElementById('音效切换').classList.toggle('active', getSettings().开启音效);
  document.getElementById('音效切换').disabled = true;

  document.getElementById('显示伤害文本切换').classList.toggle('active', getSettings().显示伤害文本);
  document.getElementById('小地图大小值').textContent =
    getSettings().小地图大小 > 0 ? `${getSettings().小地图大小}px` : '隐藏';
  document
    .getElementById('动画模式切换')
    .classList.toggle('active', ports.globalSettings.强制动画模式 ?? getSettings().动画模式);
  document.getElementById('文本模式切换').classList.toggle('active', getSettings().文本模式);
  document.getElementById('禁用点击寻路切换').classList.toggle('active', getSettings().禁用点击移动);
  document.getElementById('画面增强切换').classList.toggle('active', getSettings().画面增强);
  document.getElementById('物品光晕切换').classList.toggle('active', getSettings().物品光晕);
  document.getElementById('受伤击退切换').classList.toggle('active', getSettings().受伤时击退);
  document.getElementById('emoji样式选择').value = getSettings().emoji风格;
  document.getElementById('设置_自动移动可打断').classList.toggle('active', getSettings().自动移动可打断);
  const visionSlider = document.getElementById('相机视野滑块');
  const knockbackToggle = document.getElementById('受伤击退切换');
  const animationToggle = document.getElementById('动画模式切换');

  visionSlider.disabled = false;
  knockbackToggle.disabled = false;
  animationToggle.disabled = false;
  visionSlider.parentElement.style.opacity = '1';
  knockbackToggle.parentElement.style.opacity = '1';
  animationToggle.parentElement.style.opacity = '1';

  if (ports.globalSettings.作者设置_相机视野 !== undefined) {
    visionSlider.disabled = true;
    visionSlider.parentElement.style.opacity = '0.5';
  }
  if (ports.globalSettings.作者设置_受伤击退 !== undefined) {
    knockbackToggle.disabled = true;
    knockbackToggle.parentElement.style.opacity = '0.5';
  }
  if (ports.globalSettings.强制动画模式 !== undefined) {
    animationToggle.disabled = true;
    animationToggle.parentElement.style.opacity = '0.5';
  }

  const hotkeyContainer = document.getElementById('热键绑定容器');
  hotkeyContainer.innerHTML = '';

  let capturingInput = null;
  const originalKeybindings = { ...getSettings().热键绑定 };

  const captureHandler = (event) => {
    if (!current()) return;
    event.preventDefault();
    event.stopPropagation();
    if (!capturingInput) return;

    const newKey = event.key;
    const displayKey = newKey === ' ' ? 'Space' : newKey;
    const action = capturingInput.dataset.action;
    const temporaryKeybindings = {};
    hotkeyContainer.querySelectorAll('.热键输入').forEach((input) => {
      temporaryKeybindings[input.dataset.action] = input.value === 'Space' ? ' ' : input.value;
    });

    for (const [otherAction, assignedKey] of Object.entries(temporaryKeybindings)) {
      if (otherAction !== action && assignedKey.toLowerCase() === newKey.toLowerCase()) {
        ports.notify(`按键 '${displayKey}' 已被 '${ports.hotkeyDescriptions[otherAction]}' 使用！`, '错误');
        capturingInput.value = originalKeybindings[action] === ' ' ? 'Space' : originalKeybindings[action];
        capturingInput.classList.remove('capturing');
        capturingInput = null;
        ports.off(document, 'keydown', captureHandler, true);
        ports.off(document, 'mousedown', cancelCapture, true);
        return;
      }
    }

    capturingInput.value = displayKey;
    capturingInput.classList.remove('capturing');
    capturingInput = null;
    ports.off(document, 'keydown', captureHandler, true);
    ports.off(document, 'mousedown', cancelCapture, true);
  };

  const cancelCapture = (event) => {
    if (!current()) return;
    if (capturingInput && !capturingInput.contains(event.target)) {
      const originalKey = originalKeybindings[capturingInput.dataset.action];
      capturingInput.value = originalKey === ' ' ? 'Space' : originalKey;
      capturingInput.classList.remove('capturing');
      capturingInput = null;
      ports.off(document, 'keydown', captureHandler, true);
      ports.off(document, 'mousedown', cancelCapture, true);
    }
  };

  registerSettingsWindowCleanup(overlay, generation, () => {
    if (!capturingInput) return;
    const key = originalKeybindings[capturingInput.dataset.action];
    capturingInput.value = key === ' ' ? 'Space' : key;
    capturingInput.classList.remove('capturing');
    capturingInput = null;
    ports.off(document, 'keydown', captureHandler, true);
    ports.off(document, 'mousedown', cancelCapture, true);
  });

  Object.entries(getSettings().热键绑定).forEach(([action, key]) => {
    const entry = document.createElement('div');
    entry.className = '热键绑定条目';
    const label = document.createElement('span');
    label.textContent = ports.hotkeyDescriptions[action] || action;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = '热键输入';
    input.value = key === ' ' ? 'Space' : key;
    input.dataset.action = action;
    input.readOnly = true;

    ports.on(input, 'click', function (event) {
      if (!current()) return;
      event.stopPropagation();
      const currentInput = ports.thisValue(this);
      if (capturingInput && capturingInput !== currentInput) {
        const originalKey = originalKeybindings[capturingInput.dataset.action];
        capturingInput.value = originalKey === ' ' ? 'Space' : originalKey;
        capturingInput.classList.remove('capturing');
      }
      if (capturingInput === currentInput) return;

      currentInput.value = '...';
      currentInput.classList.add('capturing');
      capturingInput = currentInput;

      ports.off(document, 'keydown', captureHandler, true);
      ports.off(document, 'mousedown', cancelCapture, true);
      ports.on(document, 'keydown', captureHandler, true);
      ports.on(document, 'mousedown', cancelCapture, true);
    });

    entry.appendChild(label);
    entry.appendChild(input);
    hotkeyContainer.appendChild(entry);
  });

  document.getElementById('方向键大小滑块').oninput = function () {
    document.getElementById('方向键大小值').textContent = `${ports.thisValue(this).value}vmin`;
  };
  document.getElementById('移动速度滑块').oninput = function () {
    document.getElementById('移动速度值').textContent = `${ports.thisValue(this).value}ms`;
  };
  document.getElementById('相机视野滑块').oninput = function () {
    document.getElementById('相机视野值').textContent = ports.thisValue(this).value;
  };
  document.getElementById('显示伤害文本切换').onclick = function () {
    ports.thisValue(this).classList.toggle('active');
  };
  document.getElementById('小地图大小滑块').oninput = function () {
    const value = ports.thisValue(this).value;
    document.getElementById('小地图大小值').textContent = value > 0 ? `${value}px` : '隐藏';
  };
  document.getElementById('显示方向键切换').onclick = function () {
    ports.thisValue(this).classList.toggle('active');
  };
  document.getElementById('手机模式切换').onclick = function () {
    ports.thisValue(this).classList.toggle('active');
  };
  document.getElementById('动画模式切换').onclick = function () {
    if (!current() || ports.thisValue(this).disabled) return;
    if (!knockbackToggle.disabled)
      knockbackToggle.classList.toggle('active', !ports.thisValue(this).classList.contains('active'));
    ports.thisValue(this).classList.toggle('active');
  };
  document.getElementById('文本模式切换').onclick = function () {
    ports.thisValue(this).classList.toggle('active');
  };
  document.getElementById('受伤击退切换').onclick = function () {
    ports.thisValue(this).classList.toggle('active');
  };
  document.getElementById('禁用点击寻路切换').onclick = function () {
    ports.thisValue(this).classList.toggle('active');
  };
  document.getElementById('命令行风格切换').onclick = function () {
    ports.thisValue(this).classList.toggle('active');
  };
  document.getElementById('画面增强切换').onclick = function () {
    ports.thisValue(this).classList.toggle('active');
  };
  document.getElementById('物品光晕切换').onclick = function () {
    ports.thisValue(this).classList.toggle('active');
  };
  document.getElementById('设置_自动移动可打断').onclick = function () {
    ports.thisValue(this).classList.toggle('active');
  };
}

export const id = 'ui/settings/preferences-window';
