import {
  checkCdnAvailability,
  cancelCdnAvailability,
  clearEmojiCache,
  drawIcon,
  fetchAndCacheEmoji,
  getIconChar,
} from '../features/rendering/icons.js';
import { getIconHTML } from '../ui/icons.js';

const portsByRuntime = new WeakMap();
const appearanceRevisions = new WeakMap();

export function getIconAppearanceRevision(runtime) {
  return appearanceRevisions.get(runtime);
}

function invalidateIconAppearance(runtime) {
  appearanceRevisions.set(runtime, {});
}

function createPorts(runtime) {
  let active = true;
  const externalIconsAllowed =
    runtime.platform.optionalGlobal?.('ChineseDungeonOffline')?.externalIcons !== false;
  const ports = {
    isActive: () => active,
    createProbeScope: () => {
      const game = runtime.state.game,
        settings = game.游戏设置,
        style = settings.emoji风格;
      return {
        current: () =>
          active && runtime.state.game === game && game.游戏设置 === settings && settings.emoji风格 === style,
        setChecking: (value) => {
          game.emojiCdnCheckInProgress = value;
        },
        setAvailable: (value) => {
          settings.emojiCDN是否可用 = value;
        },
      };
    },
    game: {
      externalIconsAllowed,
      get textMode() {
        return runtime.state.game.游戏设置.文本模式;
      },
      get terminalMode() {
        return runtime.state.game.命令行模式开启;
      },
      get emojiStyle() {
        return runtime.state.game.游戏设置.emoji风格;
      },
      get emojiCdnAvailable() {
        return runtime.state.game.游戏设置.emojiCDN是否可用;
      },
      setEmojiCdnAvailable(value) {
        runtime.state.game.游戏设置.emojiCDN是否可用 = value;
      },
      get cellSize() {
        return runtime.state.game.单元格大小;
      },
    },
    state: {
      get cdnCheckInProgress() {
        return runtime.state.game.emojiCdnCheckInProgress;
      },
      setCdnCheckInProgress(value) {
        runtime.state.game.emojiCdnCheckInProgress = value;
      },
      get emojiImageCache() {
        return runtime.state.game.emojiImageCache;
      },
    },
    data: {
      getChineseIconMap: () => runtime.data.中文对照图标映射,
    },
    render: {
      getIconMap: () => runtime.state.render.图标映射,
    },
    platform: {
      createImage: () => new runtime.platform.Image(),
      cancelImage: (image) => image.removeAttribute?.('src'),
      setTimeout: (callback, delay) => runtime.platform.setTimeout.call(void 0, callback, delay),
      clearTimeout: (id) => runtime.platform.clearTimeout?.call(void 0, id),
      fetch: (...args) => runtime.platform.fetch.call(void 0, ...args),
      createImageBitmap: (...args) => runtime.platform.createImageBitmap.call(void 0, ...args),
      get console() {
        return runtime.platform.console;
      },
    },
    canvas: {
      setFill: () => runtime.rules.canvas.setFill,
      setFont: () => runtime.rules.canvas.setFont,
      getFontPresets: () => runtime.rules.canvas.获取字体预设,
      syncCtxCacheToReal: () => runtime.rules.canvas.同步Ctx缓存到真实值,
    },
    effects: {
      getIconChar: () => runtime.rules.icons.getIconChar,
      fetchAndCacheEmoji: () => runtime.rules.icons.fetchAndCacheEmoji,
      requestDraw: () => {
        if (active) {
          invalidateIconAppearance(runtime);
          runtime.rules.renderer?.绘制?.call(void 0);
        }
      },
    },
  };
  runtime.onDispose?.(() => {
    active = false;
    cancelCdnAvailability(ports);
    clearEmojiCache(ports);
  });
  return ports;
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function checkCdnAvailabilityWithRuntime(runtime) {
  return checkCdnAvailability(getPorts(runtime));
}

export function cancelCdnAvailabilityWithRuntime(runtime) {
  const ports = portsByRuntime.get(runtime);
  return ports ? cancelCdnAvailability(ports) : false;
}

export function getIconCharWithRuntime(runtime, key) {
  return getIconChar(key, getPorts(runtime));
}

export function getIconHTMLWithRuntime(runtime, key) {
  return getIconHTML(key, getPorts(runtime));
}

export function fetchAndCacheEmojiWithRuntime(runtime, url, iconChar) {
  return fetchAndCacheEmoji(url, iconChar, getPorts(runtime));
}

export function clearEmojiCacheWithRuntime(runtime) {
  invalidateIconAppearance(runtime);
  return clearEmojiCache(getPorts(runtime));
}

export function drawIconWithRuntime(runtime, ctx, key, screenX, screenY, size, color) {
  return drawIcon(ctx, key, screenX, screenY, size, color, getPorts(runtime));
}
