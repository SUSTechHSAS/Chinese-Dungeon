import {
  createWorkshopBrowserElementPorts,
  hideWorkshopBrowser,
  showWorkshopBrowser,
} from '../ui/workshop/browser.js';

const portsByRuntime = new WeakMap();

function getPorts(runtime) {
  let ports = portsByRuntime.get(runtime);
  if (!ports) {
    ports = {
      ...createWorkshopBrowserElementPorts(() => runtime.platform.document),
      hasGsap: () => typeof runtime.platform.optionalGlobal('gsap') !== 'undefined',
      getGsap: () => runtime.platform.globals.gsap,
      hideModeMenu: () => runtime.rules.menu.隐藏游戏模式选择.call(void 0),
      showModeMenu: () => runtime.rules.menu.显示游戏模式选择.call(void 0),
      getRefreshList: () => runtime.rules.workshop.刷新关卡列表,
    };
    portsByRuntime.set(runtime, ports);
  }
  return ports;
}

export function showWorkshopBrowserWithRuntime(runtime) {
  return showWorkshopBrowser(getPorts(runtime));
}

export function hideWorkshopBrowserWithRuntime(runtime) {
  return hideWorkshopBrowser(getPorts(runtime));
}
