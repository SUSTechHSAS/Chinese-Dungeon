import { closeSettingsMenu, copyTerminalScreen, toggleSettingsMenu } from '../ui/settings/in-game-actions.js';

import { getTerminalCellCharacter } from '../features/rendering/terminal-glyphs.js';
import {
  getInGameSettingsButtonElement,
  getInGameSettingsMenuElement,
} from '../ui/settings/in-game-elements.js';
import { getLocalActor } from './actor-directory.js';
import {
  hasNativePlayerAuthority,
  holdNetworkPlayerInputPause,
  onNetworkPlayerInputRetired,
  scheduleNetworkPlayerInput,
} from './network-player-lifecycle.js';

const menusByRuntime = new WeakMap();

function cancelMenuTimer(runtime, entry) {
  const timer = entry.timer;
  entry.timer = null;
  if (timer == null) return;
  try {
    runtime.platform.clearTimeout?.call(void 0, timer);
  } catch (error) {
    // The private close receipt is invalidated separately, even if cancellation fails.
    try {
      runtime.platform.console?.warn?.('联机设置菜单回调取消失败', error);
    } catch {}
  }
}

function currentMenu(runtime, scope, entry) {
  return (
    !scope.disposed &&
    scope.entry === entry &&
    entry.session === runtime.session &&
    entry.state === runtime.state
  );
}

function retireMenu(runtime, scope, entry, finish = false) {
  if (scope.entry !== entry) return;
  scope.entry = null;
  const complete = entry.finish;
  entry.finish = null;
  entry.close = null;
  try {
    cancelMenuTimer(runtime, entry);
  } finally {
    entry.pause?.release();
    if (finish) complete?.();
  }
}

function openPrivateMenu(runtime, scope, menu) {
  if (!hasNativePlayerAuthority(runtime)) {
    if (scope.entry) retireMenu(runtime, scope, scope.entry);
    return false;
  }
  if (scope.disposed) return true;
  if (scope.entry) retireMenu(runtime, scope, scope.entry);
  const entry = {
    menu,
    state: runtime.state,
    session: runtime.session,
    phase: 'open',
    pause: null,
    timer: null,
    close: null,
    finish: null,
  };
  scope.entry = entry;
  const pause = holdNetworkPlayerInputPause(runtime);
  if (!currentMenu(runtime, scope, entry)) pause?.release();
  else {
    entry.pause = pause;
    if (!pause) retireMenu(runtime, scope, entry);
  }
  return true;
}

function closePrivateMenu(runtime, scope, menu, begin, finish, delay) {
  if (!hasNativePlayerAuthority(runtime)) {
    if (scope.entry) retireMenu(runtime, scope, scope.entry);
    return false;
  }
  if (scope.disposed) return true;
  let entry = scope.entry;
  if (!entry || !currentMenu(runtime, scope, entry) || entry.menu !== menu) {
    if (entry) retireMenu(runtime, scope, entry);
    if (menu.classList.contains('显示')) {
      openPrivateMenu(runtime, scope, menu);
      entry = scope.entry;
    } else {
      begin();
      finish();
      return true;
    }
  }
  if (!entry) return true;
  cancelMenuTimer(runtime, entry);
  const close = {};
  entry.phase = 'closing';
  entry.close = close;
  entry.finish = finish;
  try {
    begin();
    if (!currentMenu(runtime, scope, entry) || entry.close !== close) return true;
    const timer = runtime.platform.setTimeout.call(
      void 0,
      () => {
        if (!currentMenu(runtime, scope, entry) || entry.close !== close) return;
        entry.timer = null;
        retireMenu(runtime, scope, entry, true);
      },
      delay,
    );
    if (currentMenu(runtime, scope, entry) && entry.close === close) entry.timer = timer;
    else if (timer != null) runtime.platform.clearTimeout.call(void 0, timer);
  } catch (error) {
    retireMenu(runtime, scope, entry, true);
    throw error;
  }
  return true;
}

function menuScope(runtime) {
  let scope = menusByRuntime.get(runtime);
  if (scope) return scope;
  scope = { entry: null, menu: null, disposed: false };
  menusByRuntime.set(runtime, scope);
  const stop = onNetworkPlayerInputRetired(runtime, () => {
    if (scope.disposed || runtime.disposed === true) return;
    const entry = scope.entry;
    if (entry?.phase === 'closing') retireMenu(runtime, scope, entry, currentMenu(runtime, scope, entry));
    else if (entry?.pause && !entry.pause.current()) retireMenu(runtime, scope, entry);
    // An already-open local menu can become native during negotiation. Hydration
    // replaces its old attribute lock, so acquire only a private client pause.
    if (!scope.entry && !scope.disposed && hasNativePlayerAuthority(runtime) && scope.menu) {
      if (scope.menu.classList.contains('显示')) openPrivateMenu(runtime, scope, scope.menu);
      else if (scope.menu.classList.contains('隐藏')) scope.menu.classList.remove('隐藏');
    }
  });
  // Explicit leave hides this menu in network-mode-exit. Its private pause must
  // end at the same boundary, even though the runtime/session objects are reused.
  // A transport reset alone keeps a still-visible menu and its pause intact.
  const stopExit = runtime.events?.on?.('session:disconnected', () => {
    if (!scope.entry) return;
    retireMenu(runtime, scope, scope.entry);
    scope.menu?.classList.remove('显示', '隐藏');
  });
  runtime.onDispose?.(() => {
    scope.disposed = true;
    stop();
    stopExit?.();
    if (scope.entry) retireMenu(runtime, scope, scope.entry);
  });
  return scope;
}

function requireLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('In-game settings operation requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('In-game settings only has the existing local-player capability');
  return actor;
}

function resolveLocalActor(runtime, actor) {
  return actor === undefined ? getLocalActor(runtime) : actor;
}

function createPorts(runtime, actor) {
  const menu = menuScope(runtime);
  const assertActor = (target) => {
    if (target !== actor) throw new TypeError('In-game settings capability received a foreign actor');
  };
  const state = (target) => {
    assertActor(target);
    return runtime.state;
  };
  return {
    isDeathScreenVisible: (target) => state(target).ui.死亡界面已显示,
    isCustomLevel: (target) => state(target).game.是否是自定义关卡,
    isTutorialFloor: (target) => state(target).game.是否为教程层,
    getGameState: (target) => state(target).game.游戏状态,
    isDeveloperMode: (target) => state(target).game.开发者模式,
    isTerminalMode: (target) => state(target).game.命令行模式开启,
    getViewSize: (target) => state(target).render.相机显示边长,
    getViewportOffsetX: (target) => state(target).render.视口偏移X,
    getViewportOffsetY: (target) => state(target).render.视口偏移Y,
    getActorPosition: (target) => {
      assertActor(target);
      return target.position;
    },
    getDungeon: (target) => state(target).world.地牢,
    getDungeonSize: (target) => state(target).world.地牢大小,
    getCellType: (target, name) => {
      assertActor(target);
      return runtime.data.单元格类型[name];
    },
    getWallCharacter: (target) => {
      assertActor(target);
      return runtime.rules.display.获取墙壁字符;
    },
    getCellCharacter: (target) => {
      assertActor(target);
      return (x, y) => Reflect.apply(runtime.rules.settings.获取单元格字符, void 0, [x, y, target]);
    },
    getMenu: (target) => {
      assertActor(target);
      const element = getInGameSettingsMenuElement(runtime.platform.document);
      menu.menu = element;
      return element;
    },
    getButton: (target, id) => {
      assertActor(target);
      return getInGameSettingsButtonElement(runtime.platform.document, id);
    },
    schedule: (target, callback, delay) => {
      assertActor(target);
      return scheduleNetworkPlayerInput(runtime, 'timeout', callback, delay);
    },
    adjustMovement: (target, amount) => {
      assertActor(target);
      if (hasNativePlayerAuthority(runtime)) return;
      target.attributes.允许移动 += amount;
    },
    usesPrivatePause: (target) => {
      assertActor(target);
      return hasNativePlayerAuthority(runtime);
    },
    openPrivatePause: (target, element) => {
      assertActor(target);
      return openPrivateMenu(runtime, menu, element);
    },
    closePrivatePause: (target, element, begin, finish, delay) => {
      assertActor(target);
      return closePrivateMenu(runtime, menu, element, begin, finish, delay);
    },
    notify: (target, ...args) => {
      assertActor(target);
      return runtime.rules.notifications.显示通知.call(void 0, ...args);
    },
    copyText: (target, value) => {
      assertActor(target);
      return runtime.rules.clipboard.CopyTextToClipboard.call(void 0, value);
    },
    closeSettings: (target) => {
      assertActor(target);
      return Reflect.apply(runtime.rules.settings.关闭设置菜单, void 0, [target]);
    },
  };
}

export function toggleInGameSettings(runtime, actor) {
  const localActor = requireLocalActor(runtime, actor);
  return toggleSettingsMenu(localActor, createPorts(runtime, localActor));
}

export function getInGameCellCharacter(runtime, actor, x, y) {
  const localActor = requireLocalActor(runtime, actor);
  return getTerminalCellCharacter(localActor, x, y, createPorts(runtime, localActor));
}

export function copyInGameTerminalScreen(runtime, actor) {
  const localActor = requireLocalActor(runtime, actor);
  return copyTerminalScreen(localActor, createPorts(runtime, localActor));
}

export function closeInGameSettings(runtime, actor) {
  const localActor = requireLocalActor(runtime, actor);
  return closeSettingsMenu(localActor, createPorts(runtime, localActor));
}

export function toggleInGameSettingsForRuntime(runtime, actor) {
  return toggleInGameSettings(runtime, resolveLocalActor(runtime, actor));
}

export function getInGameCellCharacterForRuntime(runtime, x, y, actor) {
  return getInGameCellCharacter(runtime, resolveLocalActor(runtime, actor), x, y);
}

export function copyInGameTerminalScreenForRuntime(runtime, actor) {
  return copyInGameTerminalScreen(runtime, resolveLocalActor(runtime, actor));
}

export function closeInGameSettingsForRuntime(runtime, actor) {
  return closeInGameSettings(runtime, resolveLocalActor(runtime, actor));
}
