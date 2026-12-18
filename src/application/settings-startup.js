import {
  getSettingsButtonElement,
  getSettingsCloseButtonElement,
  getSettingsSaveButtonElement,
} from '../ui/settings/preferences-view.js';
import { getLocalActor } from './actor-directory.js';

export function getSettingsButtonViewWithRuntime(runtime) {
  return getSettingsButtonElement(runtime.platform.document);
}

export function bindSettingsOpenWithRuntime(runtime) {
  const dom = runtime.dom;
  const on = dom.on;
  const target = runtime.view.设置按钮_主菜单;
  const openSettings = runtime.rules.settings.打开设置窗口;

  return Reflect.apply(on, dom, [target, 'click', openSettings]);
}

/** Adapt the DOM click event to the settings rule's explicit local-actor contract. */
export function bindSettingsCloseWithRuntime(runtime) {
  const dom = runtime.dom;
  const on = dom.on;
  const document = runtime.platform.document;
  const target = getSettingsCloseButtonElement(document);
  const closeSettings = runtime.rules.settings.关闭设置窗口;
  const listener = function closeSettingsFromClick() {
    return Reflect.apply(closeSettings, this, [getLocalActor(runtime)]);
  };

  return Reflect.apply(on, dom, [target, 'click', listener]);
}

export function bindSettingsSaveWithRuntime(runtime) {
  const dom = runtime.dom;
  const on = dom.on;
  const document = runtime.platform.document;
  const target = getSettingsSaveButtonElement(document);
  const saveSettings = runtime.rules.settings.保存并应用设置;

  return Reflect.apply(on, dom, [target, 'click', saveSettings]);
}
