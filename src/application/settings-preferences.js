import {
  applyGameSettings,
  applySettingsForm,
  closeGameSettingsWindow,
  mergeSavedSettings,
} from '../features/settings/preferences.js';
import { createSettingsFormView, selectLocalEmojiStyle } from '../ui/settings/preferences-view.js';
import { openGameSettingsWindow } from '../ui/settings/preferences-window.js';
import { refreshInventoryItemIcons } from '../ui/inventory/item-icons.js';
import { getLocalActor } from './actor-directory.js';
import { displayedEquipmentPage } from './network-equipment-page.js';
import { clearEmojiCacheWithRuntime, cancelCdnAvailabilityWithRuntime } from './icons.js';
import { retireSettingsWindowView } from '../ui/settings/window-lifecycle.js';
import { acquireNetworkModalInput } from './network-modal-input.js';
import { hasNativePlayerAuthority, onNetworkPlayerInputRetired } from './network-player-lifecycle.js';
import { restoreGameSurfaceFocus } from '../ui/input/game-focus.js';

const portsByRuntime = new WeakMap();
const lifetimes = new WeakMap();
const buttonOwners = new WeakMap();

function releaseWindowLock(window, focus = false) {
  const canFocus = focus && window?.pause?.canFocus();
  window?.pause?.release();
  if (window) window.pause = null;
  if (canFocus) restoreGameSurfaceFocus(window.document, window.overlay);
  if (!window?.locked) return;
  window.locked = false;
  window.attributes.允许移动 = Math.max(0, window.attributes.允许移动 - 1);
}

function releaseSaveButton(record) {
  const button = record.button;
  if (button && buttonOwners.get(button) === record) {
    buttonOwners.delete(button);
    button.disabled = record.buttonWasDisabled;
  }
}

function cancelSave(runtime, state) {
  const record = state.save;
  if (!record) return;
  state.save = null;
  record.cancelled = true;
  releaseSaveButton(record);
  if (record.probing) cancelCdnAvailabilityWithRuntime(runtime);
  record.cancelWait();
  record.finish(false);
}

function lifetime(runtime) {
  if (!lifetimes.has(runtime)) {
    const state = { active: true, window: null, save: null };
    lifetimes.set(runtime, state);
    const retire = () => {
      cancelSave(runtime, state);
      const window = state.window;
      if (!window) return;
      window.closed = true;
      releaseWindowLock(window);
      retireSettingsWindowView(window.overlay);
      window.overlay.classList.remove('显示');
      window.overlay.style.display = 'none';
    };
    const stopExit = runtime.events?.on?.('session:disconnected', retire);
    const stopInput = onNetworkPlayerInputRetired(runtime, () => {
      const window = state.window;
      // First hydration can turn a locally opened window into a native one.
      // Retire only its captured local lock, then use client input ownership.
      if (window?.locked && !window.closed && hasNativePlayerAuthority(runtime)) {
        releaseWindowLock(window);
        window.pause = acquireNetworkModalInput(runtime);
      }
    });
    runtime.onDispose?.(() => {
      state.active = false;
      stopExit?.();
      stopInput();
      retire();
    });
  }
  return lifetimes.get(runtime);
}

function beginWindow(runtime, overlay) {
  const state = lifetime(runtime);
  cancelSave(runtime, state);
  if (state.window) {
    state.window.closed = true;
    releaseWindowLock(state.window);
    if (state.window.overlay !== overlay) {
      retireSettingsWindowView(state.window.overlay);
      state.window.overlay.style.display = 'none';
    }
  }
  state.window = {
    actor: getLocalActor(runtime),
    document: runtime.platform.document,
    platform: runtime.platform,
    game: runtime.state.game,
    settings: runtime.state.game.游戏设置,
    overlay,
    closed: false,
    locked: false,
    attributes: null,
    pause: null,
  };
}

/** The in-game opener delegates its +1 here; repeated opens never inherit another lock. */
export function claimGameSettingsMovementLock(runtime, actor) {
  const state = lifetimes.get(runtime);
  if (state && !state.active) return true;
  const window = state?.window;
  if (!window || window.closed || window.actor !== actor) return false;
  if (hasNativePlayerAuthority(runtime)) {
    if (window.locked) releaseWindowLock(window);
    if (!window.pause?.current()) window.pause = acquireNetworkModalInput(runtime);
    return true;
  }
  if (!window.locked) {
    window.attributes = actor.attributes;
    window.attributes.允许移动++;
    window.locked = true;
  }
  return true;
}

function requireLocalActor(runtime, actor) {
  const localActor = getLocalActor(runtime);
  if (actor !== localActor)
    throw new TypeError('Game settings only have the existing local-player capability');
  return localActor;
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) {
    portsByRuntime.set(runtime, {
      onWindowOpen: (overlay) => beginWindow(runtime, overlay),
      get state() {
        return runtime.state;
      },
      get data() {
        return runtime.data;
      },
      get rules() {
        return runtime.rules;
      },
      get platform() {
        return runtime.platform;
      },
      get document() {
        return runtime.platform.document;
      },
      get settings() {
        return runtime.state.game.游戏设置;
      },
      get globalSettings() {
        return runtime.state.game.自定义全局设置;
      },
      get cameraSize() {
        return runtime.state.render.相机显示边长;
      },
      get commandLineMode() {
        return runtime.state.game.命令行模式开启;
      },
      get hotkeyDescriptions() {
        return runtime.data.热键绑定描述;
      },
      get requestAnimationFrame() {
        return runtime.platform.requestAnimationFrame;
      },
      get dom() {
        return runtime.dom;
      },
      get compat() {
        return runtime.compat;
      },
      on(target, type, callback, capture) {
        return runtime.dom.on(target, type, callback, capture);
      },
      off(target, type, callback, capture) {
        return runtime.dom.off(target, type, callback, capture);
      },
      thisValue(value) {
        return runtime.compat.thisValue(value);
      },
      notify(...args) {
        return runtime.rules.notifications.显示通知.call(void 0, ...args);
      },
      useEquipmentSlot(actor, slot) {
        requireLocalActor(runtime, actor);
        return runtime.rules.equipment.使用装备槽物品.call(void 0, slot, actor);
      },
      getEquipmentPage: (actor) => displayedEquipmentPage(runtime, actor),
    });
  }
  return portsByRuntime.get(runtime);
}

function selectLocalActor(runtime, actor) {
  const localActor = getLocalActor(runtime);
  if (actor == null) return localActor;
  return requireLocalActor(runtime, actor);
}

export function applyGameSettingsWithRuntime(runtime, actor) {
  return applyGameSettings(selectLocalActor(runtime, actor), getPorts(runtime));
}

export function openGameSettingsWindowWithRuntime(runtime) {
  if (!lifetime(runtime).active) return false;
  return openGameSettingsWindow(getPorts(runtime));
}

export function closeGameSettingsWindowWithRuntime(runtime, actor) {
  const selected = selectLocalActor(runtime, actor),
    state = lifetime(runtime),
    window = state.window;
  cancelSave(runtime, state);
  if (window?.closed) return false;
  if (window) {
    window.closed = true;
    if (runtime.platform.document !== window.document) {
      releaseWindowLock(window);
      retireSettingsWindowView(window.overlay);
      window.overlay.style.display = 'none';
      return false;
    }
    return closeGameSettingsWindow(selected, {
      document: window.document,
      overlay: window.overlay,
      platform: window.platform,
      state: { game: { 游戏设置: window.settings } },
      releaseMovementLock: () => releaseWindowLock(window, true),
    });
  }
  return closeGameSettingsWindow(selected, getPorts(runtime));
}

export function refreshInventoryItemIconsWithRuntime(runtime) {
  return refreshInventoryItemIcons({
    get document() {
      return runtime.platform.document;
    },
    getSettings: () => runtime.state.game.游戏设置,
    getIconHTML: () => runtime.rules.icons.getIconHTML,
  });
}

export function loadGameSettingsWithRuntime(runtime) {
  const savedSettings = runtime.platform.localStorage.getItem('ChineseDungeonSettings');
  if (savedSettings) {
    try {
      const parsedSettings = JSON.parse(savedSettings);
      mergeSavedSettings(runtime.state.game.游戏设置, parsedSettings);
    } catch (error) {
      runtime.platform.console.error('加载设置失败:', error);
      runtime.platform.localStorage.removeItem('ChineseDungeonSettings');
    }
  }
  applyGameSettingsWithRuntime(runtime, getLocalActor(runtime));
}

function readFormSettings(settings, document, globalSettings) {
  const candidate = { ...settings, 热键绑定: { ...settings.热键绑定 } };
  applySettingsForm({ getSettings: () => candidate, ...createSettingsFormView(document) });
  // A disabled author-controlled row displays the effective map rule. Do not
  // persist that rule over the player's preference for their next ordinary game.
  if (globalSettings?.强制动画模式 !== undefined) candidate.动画模式 = settings.动画模式;
  return candidate;
}
const settingsSignature = (settings) => JSON.stringify({ ...settings, emojiCDN是否可用: undefined });

function settingsNotice(runtime, message, level) {
  try {
    runtime.rules.notifications.显示通知.call(void 0, message, level);
  } catch (error) {
    runtime.platform.console?.error?.('设置提示失败', error);
  }
}

/** Stage the form until its probe is settled; only the current save/window may commit or close. */
export function saveGameSettingsWithRuntime(runtime) {
  const state = lifetime(runtime);
  if (!state.active || state.window?.closed) return Promise.resolve(false);
  const actor = getLocalActor(runtime),
    game = runtime.state.game,
    settings = game.游戏设置;
  const document = runtime.platform.document,
    storage = runtime.platform.localStorage,
    window = state.window;
  if (
    window &&
    (window.document !== document ||
      window.actor !== actor ||
      window.game !== game ||
      window.settings !== settings)
  )
    return Promise.resolve(false);
  let candidate, baseline, signature;
  try {
    baseline = { ...settings, 热键绑定: { ...settings.热键绑定 } };
    candidate = readFormSettings(baseline, document, game.自定义全局设置);
    signature = settingsSignature(candidate);
  } catch (error) {
    settingsNotice(runtime, '设置数据无效，请重新打开设置窗口。', '错误');
    return Promise.resolve(false);
  }
  if (state.save?.current() && state.save.signature === signature) return state.save.promise;
  cancelSave(runtime, state);
  let resolve, cancelWait;
  const record = {
    signature,
    probing: false,
    cancelled: false,
    settled: false,
    button: null,
    promise: new Promise((done) => {
      resolve = done;
    }),
    cancellation: new Promise((done) => {
      cancelWait = done;
    }),
  };
  record.cancelWait = cancelWait;
  record.current = () =>
    state.active &&
    state.save === record &&
    !record.cancelled &&
    state.window === window &&
    !window?.closed &&
    runtime.state.game === game &&
    game.游戏设置 === settings &&
    runtime.platform.document === document &&
    runtime.platform.localStorage === storage &&
    getLocalActor(runtime) === actor;
  record.finish = (result) => {
    if (record.settled) return;
    record.settled = true;
    if (state.save === record) state.save = null;
    releaseSaveButton(record);
    resolve(result);
  };
  state.save = record;
  (async () => {
    try {
      record.button = document.getElementById('保存设置按钮');
      if (record.button) {
        record.buttonWasDisabled = record.button.disabled;
        buttonOwners.set(record.button, record);
        record.button.disabled = true;
      }
      const probeNeeded = candidate.emoji风格 !== settings.emoji风格 && candidate.emoji风格 !== 'local';
      let available = settings.emojiCDN是否可用;
      if (probeNeeded) {
        record.probing = true;
        let probe;
        try {
          probe = runtime.rules.icons.checkCdnAvailability.call(void 0);
        } catch {
          probe = Promise.resolve(false);
        }
        const result = await Promise.race([
          Promise.resolve(probe).then(
            (value) => ({ available: Boolean(value) }),
            () => ({ available: false }),
          ),
          record.cancellation.then(() => ({ cancelled: true })),
        ]);
        record.probing = false;
        if (result.cancelled || !record.current()) return false;
        available = result.available;
      }
      if (!record.current()) return false;
      if (settingsSignature(readFormSettings(baseline, document, game.自定义全局设置)) !== signature) {
        settingsNotice(runtime, '设置已变更，请再次保存。', '信息');
        return false;
      }
      candidate.emojiCDN是否可用 = available;
      const fallback = probeNeeded && !available;
      if (fallback) candidate.emoji风格 = 'local';
      // A storage failure leaves the proposed form unapplied and the owned window open for retry.
      storage.setItem('ChineseDungeonSettings', JSON.stringify(candidate));
      if (!record.current()) return false;
      const hotkeys = settings.热键绑定;
      Object.assign(settings, candidate);
      settings.热键绑定 = hotkeys;
      for (const key of Object.keys(hotkeys)) if (!(key in candidate.热键绑定)) delete hotkeys[key];
      Object.assign(hotkeys, candidate.热键绑定);
      if (fallback) selectLocalEmojiStyle(document);
      if (probeNeeded && available) clearEmojiCacheWithRuntime(runtime);
      applyGameSettingsWithRuntime(runtime, actor);
      if (!record.current()) return true;
      if (fallback) settingsNotice(runtime, 'Emoji CDN 不可用，已自动切换回本地字体。', '警告');
      if (!record.current()) return true;
      settingsNotice(runtime, '设置已保存！', '成功');
      if (record.current()) {
        state.save = null;
        releaseSaveButton(record);
        closeGameSettingsWindowWithRuntime(runtime, actor);
      }
      return true;
    } catch (error) {
      if (record.current()) settingsNotice(runtime, '保存设置失败，请重试或取消。', '错误');
      return false;
    }
  })().then(record.finish, () => record.finish(false));
  return record.promise;
}
