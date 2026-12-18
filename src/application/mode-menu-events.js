import {
  bindModeMenuOpenEvents,
  bindModeMenuReturnEvents,
  createModeMenuElementPorts,
} from '../ui/mode-menu-events.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    ...createModeMenuElementPorts(() => runtime.platform.document),
    getNewGameButton: () => runtime.view.新建游戏按钮,
    getReturnButton: () => runtime.view.返回主菜单按钮,
    on: (target, type, listener) => runtime.dom.on(target, type, listener),
    getShowModeMenu: () => runtime.rules.menu.显示游戏模式选择,
    getShowTutorialMenu: () => runtime.rules.tutorialMenu.显示教程选择菜单,
    getHideTutorialMenu: () => runtime.rules.tutorialMenu.隐藏教程选择菜单,
    getHideModeMenu: () => runtime.rules.menu.隐藏游戏模式选择,
    getShowMainMenu: () => runtime.rules.menu.显示主菜单,
    invoke: (rule, args) => Reflect.apply(rule, runtime.compat.thisValue(undefined), args),
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function bindModeMenuOpenWithRuntime(runtime) {
  return bindModeMenuOpenEvents(getPorts(runtime));
}

export function bindModeMenuReturnWithRuntime(runtime) {
  return bindModeMenuReturnEvents(getPorts(runtime));
}
