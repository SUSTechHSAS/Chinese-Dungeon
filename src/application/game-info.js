import {
  bindGameInfoCloseButton,
  bindGameInfoOverlay,
  bindGameInfoTitle,
  getCloseGameInfoButtonElement,
  getGameInfoOverlayElement,
  getGameTitleElement,
  hideGameInfo,
  showGameInfo,
} from '../ui/game-info-panel.js';

const portsByRuntime = new WeakMap();

export function getGameTitleElementWithRuntime(runtime) {
  return getGameTitleElement(runtime.platform.document);
}

export function getGameInfoOverlayElementWithRuntime(runtime) {
  return getGameInfoOverlayElement(runtime.platform.document);
}

export function getCloseGameInfoButtonElementWithRuntime(runtime) {
  return getCloseGameInfoButtonElement(runtime.platform.document);
}

function createPorts(runtime) {
  return {
    getOverlay() {
      return getGameInfoOverlayElement(runtime.platform.document);
    },
    getTitle() {
      return runtime.view.gameTitle;
    },
    getOverlayView() {
      return runtime.view.gameInfoOverlay;
    },
    getCloseButton() {
      return runtime.view.closeGameInfoBtn;
    },
    getShow() {
      return runtime.rules.gameInfo.showGameInfo;
    },
    getHide() {
      return runtime.rules.gameInfo.hideGameInfo;
    },
    requestFrame(callback) {
      return runtime.platform.requestAnimationFrame.call(void 0, callback);
    },
    schedule(callback, delay) {
      return runtime.platform.setTimeout.call(void 0, callback, delay);
    },
    on(target, type, listener, options) {
      return runtime.dom.on(target, type, listener, options);
    },
    invoke(rule, args) {
      return Reflect.apply(rule, undefined, args);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function showGameInfoWithRuntime(runtime) {
  return showGameInfo(getPorts(runtime));
}

export function hideGameInfoWithRuntime(runtime) {
  return hideGameInfo(getPorts(runtime));
}

export function bindGameInfoTitleWithRuntime(runtime) {
  return bindGameInfoTitle(getPorts(runtime));
}

export function bindGameInfoCloseButtonWithRuntime(runtime) {
  return bindGameInfoCloseButton(getPorts(runtime));
}

export function bindGameInfoOverlayWithRuntime(runtime) {
  return bindGameInfoOverlay(getPorts(runtime));
}
