import { bindVersionInfo, getVersionInfoElement as getVersionInfoView } from '../ui/input/version-info.js';
import { unlockTitleDeveloper, isTitleDeveloperUnlocked } from './title-developer.js';

const portsByRuntime = new WeakMap();

/** Resolve the version label through the current runtime platform composition. */
export function getVersionInfoElement(runtime) {
  return getVersionInfoView(runtime.platform.document);
}

function createPorts(runtime) {
  return {
    getElement() {
      return runtime.view.版本信息元素;
    },
    on(target, type, listener, options) {
      return runtime.dom.on(target, type, listener, options);
    },
    incrementClickCount() {
      runtime.state.game.versionClickCount++;
    },
    canUnlockDeveloper() {
      return runtime.state.game.游戏状态 === '主菜单' && runtime.state.network?.联机模式 !== true;
    },
    getClickCount() {
      return runtime.state.game.versionClickCount;
    },
    isDeveloperMode() {
      return isTitleDeveloperUnlocked(runtime);
    },
    setDeveloperMode(value) {
      return value === true && unlockTitleDeveloper(runtime);
    },
    notify(...args) {
      return Reflect.apply(runtime.rules.notifications.显示通知, undefined, args);
    },
    animate(element, from, to) {
      return runtime.platform.globals.gsap.fromTo(element, from, to);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function bindVersionInfoWithRuntime(runtime) {
  return bindVersionInfo(getPorts(runtime));
}
