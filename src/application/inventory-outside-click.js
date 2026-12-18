import { bindInventoryOutsideClick } from '../ui/inventory/outside-click.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    getDocument: () => runtime.platform.document,
    on: (target, type, callback) => runtime.dom.on(target, type, callback),
    get document() {
      return runtime.platform.document;
    },
    getInventoryVisible: () => runtime.state.ui.界面可见性.背包,
    getTutorialHintVisible: () => runtime.state.ui.教程提示已显示,
    closeGlobalSettings: () =>
      Reflect.apply(runtime.rules.editorSettings.关闭全局设置窗口, runtime.compat.thisValue(undefined), []),
    toggleInventory: () =>
      Reflect.apply(runtime.rules.inventory.切换背包显示, runtime.compat.thisValue(undefined), []),
    closeTutorialHint: () =>
      Reflect.apply(runtime.rules.tutorial.关闭教程提示, runtime.compat.thisValue(undefined), []),
    toggleSettingsMenu: () =>
      Reflect.apply(runtime.rules.settings.切换设置菜单, runtime.compat.thisValue(undefined), []),
    closeTutorialReplay: () =>
      Reflect.apply(runtime.rules.tutorial.关闭教程回放窗口, runtime.compat.thisValue(undefined), []),
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function bindInventoryOutsideClickWithRuntime(runtime) {
  return bindInventoryOutsideClick(getPorts(runtime));
}
