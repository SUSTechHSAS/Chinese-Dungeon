import {
  bindCancelSiftingButton,
  bindCloseSifterButton,
  bindSifterButton,
  bindStartSiftingButton,
  getSeedSearchElement,
} from '../ui/seed-search/events-panel.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    get view() {
      return runtime.view;
    },
    get openWindow() {
      return runtime.rules.seedSearch.打开种子筛选器窗口;
    },
    get closeWindow() {
      return runtime.rules.seedSearch.关闭种子筛选器窗口;
    },
    get startSifting() {
      return runtime.rules.seedSearch.开始筛选种子;
    },
    on(target, type, callback) {
      return runtime.dom.on(target, type, callback);
    },
    cancelSifting() {
      runtime.state.game.isSifting = false;
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function getSeedSearchView(runtime, id) {
  return getSeedSearchElement(id, runtime.platform.document);
}

export function bindSifterButtonWithRuntime(runtime) {
  return bindSifterButton(getPorts(runtime));
}

export function bindCloseSifterButtonWithRuntime(runtime) {
  return bindCloseSifterButton(getPorts(runtime));
}

export function bindStartSiftingButtonWithRuntime(runtime) {
  return bindStartSiftingButton(getPorts(runtime));
}

export function bindCancelSiftingButtonWithRuntime(runtime) {
  return bindCancelSiftingButton(getPorts(runtime));
}
