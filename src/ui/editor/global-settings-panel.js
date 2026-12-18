import {
  globalSettingFields,
  globalSettingsLoadOrder,
  globalSettingsSaveOrder,
  globalSettingsLevelOrder,
  readGlobalSetting,
  writeGlobalSetting,
  applyGlobalCameraSize,
  hasGlobalWeather,
  saveGlobalWeather,
} from '../../features/editor/settings-schema.js';
import { installGlobalSettingsActions } from './settings-actions.js';

function loadFields(ports, order) {
  for (const name of order) {
    const field = globalSettingFields[name];
    ports.document.getElementById(field.id)[field.control] = readGlobalSetting(ports, field);
  }
}

function saveFields(ports, order) {
  for (const name of order) {
    const field = globalSettingFields[name];
    writeGlobalSetting(ports, field, () => ports.document.getElementById(field.id)[field.control]);
  }
}

function renderGlobalWeather(ports) {
  const container = ports.document.getElementById('天气选择容器');
  container.innerHTML = '';
  ports.weatherTypes.forEach((weather) => {
    const wrapper = ports.document.createElement('div');
    wrapper.className = '天气选项';
    const checkbox = ports.document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = `天气_${weather}`;
    checkbox.value = weather;
    if (hasGlobalWeather(ports, weather)) checkbox.checked = true;
    const label = ports.document.createElement('label');
    label.htmlFor = `天气_${weather}`;
    label.textContent = weather;
    wrapper.appendChild(checkbox);
    wrapper.appendChild(label);
    container.appendChild(wrapper);
  });
}

export function openGlobalSettings(ports) {
  const panel = ports.document.getElementById('全局设置窗口');
  loadFields(ports, globalSettingsLoadOrder);
  ports.document.getElementById('设置_相机视野大小').value = ports.cameraSize;
  loadFields(ports, globalSettingsLevelOrder);
  renderGlobalWeather(ports);
  panel.style.display = 'block';
  panel.style.opacity = 0;
  panel.style.transform = 'translate(-50%, -50%) scale(0.9)';
  Reflect.apply(ports.effects.getRequestFrame(ports.actor), undefined, [
    () => {
      panel.style.transition = 'opacity 0.3s ease, transform 0.3s cubic-bezier(0.68, -0.55, 0.27, 1.55)';
      panel.style.opacity = 1;
      panel.style.transform = 'translate(-50%, -50%) scale(1)';
    },
  ]);
  installGlobalSettingsActions(ports);
}

export function closeGlobalSettings(ports) {
  const panel = ports.document.getElementById('全局设置窗口');
  if (!panel || panel.style.display === 'none') return;
  panel.style.opacity = 0;
  panel.style.display = 'none';
  panel.style.transform = 'translate(-50%, -50%) scale(0.9)';
}

export function saveGlobalSettings(ports) {
  saveFields(ports, globalSettingsSaveOrder);
  applyGlobalCameraSize(ports, () => ports.document.getElementById('设置_相机视野大小').value);
  saveFields(ports, globalSettingsLevelOrder);
  saveGlobalWeather(ports, (append) => {
    ports.document
      .querySelectorAll('#天气选择容器 input:checked')
      .forEach((checkbox) => append(() => checkbox.value));
  });
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['全局设置已保存！', '成功']);
  Reflect.apply(ports.effects.getCloseSettings(ports.actor), undefined, []);
}
