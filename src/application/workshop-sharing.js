import {
  decodeWorkshopShare,
  encodeWorkshopShare,
  readWorkshopSharedLevelHash,
  safeDecodeWorkshopShare,
} from '../features/workshop/sharing.js';
import {
  getSharedLevelDocumentTitle,
  getSharedLevelMainMenuElement,
  setSharedLevelMenuVisible,
} from '../ui/workshop/shared-level-menu.js';
import { startGameForRuntime } from './game-start.js';

const portsByRuntime = new WeakMap();

function getPorts(runtime) {
  let ports = portsByRuntime.get(runtime);
  if (!ports) {
    ports = {
      getBtoa: () => runtime.platform.btoa,
      getAtob: () => runtime.platform.atob,
      getHash: () => runtime.platform.window.location.hash,
      getMainMenuElement: () => getSharedLevelMainMenuElement(runtime.platform.document),
      warn: (...args) => Reflect.apply(runtime.platform.console.warn, runtime.platform.console, args),
    };
    portsByRuntime.set(runtime, ports);
  }
  return ports;
}

function loadSharedLevelFromHash(runtime) {
  try {
    const result = readWorkshopSharedLevelHash(getPorts(runtime));
    if (!result.matched) return;

    setSharedLevelMenuVisible(false, getPorts(runtime));
    startGameForRuntime(runtime, [result.levelData, true]);
    runtime.platform.history.pushState(
      '',
      getSharedLevelDocumentTitle(runtime.platform.document),
      runtime.platform.window.location.pathname + runtime.platform.window.location.search,
    );
  } catch (error) {
    Reflect.apply(runtime.platform.console.error, runtime.platform.console, ['从URL加载关卡失败:', error]);
    runtime.platform.alert.call(void 0, '加载创意关卡失败，数据可能已损坏！将返回主菜单。');
    setSharedLevelMenuVisible(true, getPorts(runtime));
  }
}

export function encodeWorkshopShareWithRuntime(runtime, value) {
  return encodeWorkshopShare(value, getPorts(runtime));
}

export function decodeWorkshopShareWithRuntime(runtime, value) {
  return safeDecodeWorkshopShare(value, getPorts(runtime));
}

export function initializeWorkshopSharingWithRuntime(runtime) {
  runtime.dom.on(runtime.platform.window, 'load', () => loadSharedLevelFromHash(runtime));
}
