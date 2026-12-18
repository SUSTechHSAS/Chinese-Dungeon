import { handlePlayerKeyboardDown, handlePlayerKeyboardUp } from '../features/player/keyboard-controls.js';
import { getLocalActor } from './actor-directory.js';
import { targetsFence } from './fences.js';
import { movementInputPosition } from '../features/rendering/movement-animation.js';
import { runtimeDateNow } from './runtime-clock.js';
import {
  cancelNetworkPlayerInput,
  captureNetworkPlayerInput,
  hasNativePlayerAuthority,
  isNativePlayerInputBlocked,
  isNativePlayerInputPaused,
  onNetworkPlayerInputRetired,
  releaseBlockedNetworkPlayerKey,
  retireNetworkPlayerInput,
  scheduleNetworkPlayerInput,
} from './network-player-lifecycle.js';

const portsByRuntime = new WeakMap();
const keyboardFocusByRuntime = new WeakMap();
const heldMovementKeys = new WeakMap();
const keyboardDirections = {
  arrowup: 'up',
  w: 'up',
  arrowdown: 'down',
  s: 'down',
  arrowleft: 'left',
  a: 'left',
  arrowright: 'right',
  d: 'right',
};
const oppositeDirection = { left: 'right', right: 'left', up: 'down', down: 'up' };

/** Keep physical keys for the current direction object. Retiring input discards that object. */
function setNativeMovementKey(directions, event, direction, pressed) {
  const key = event.key.toLowerCase();
  const opposite = oppositeDirection[direction];
  let held = heldMovementKeys.get(directions);
  if (pressed) {
    if (event.repeat || held?.has(key)) return false;
    if (!held) heldMovementKeys.set(directions, (held = new Map()));
    held.set(key, direction);
    if (directions[direction] && !directions[opposite]) return false;
    directions[direction] = true;
    directions[opposite] = false;
    return true;
  }
  if (!held?.delete(key)) return false;
  if (!directions[direction]) return true; // The opposite key already superseded this one.
  let latest;
  for (const candidate of held.values())
    if (candidate === direction || candidate === opposite) latest = candidate;
  directions[direction] = latest === direction;
  if (latest === opposite) directions[opposite] = true;
  return true;
}

function isEditableKeyboardEvent(runtime, event) {
  const editable = (element) =>
    ['textarea', 'input', 'select'].includes(element?.tagName?.toLowerCase()) ||
    element?.isContentEditable === true;
  return editable(event.target) || editable(runtime.platform.document.activeElement);
}

function stopKeyboardMovement(runtime, actor, ports) {
  const input = runtime.state.input;
  ports.clearMovementStartTimer(actor);
  input.开始移动定时器 = null;
  // The offline movement field can hold a RAF, not only the historical timeout.
  if (cancelNetworkPlayerInput(runtime, 'frame', input.移动定时器)) input.移动定时器 = null;
  ports.stopMovement(actor);
  input.移动定时器 = null;
  input.单击移动定时器 = null;
  input.移动状态 = { up: false, down: false, left: false, right: false };
  input.长按移动 = false;
}

function stopKeyboardHolds(runtime) {
  if (hasNativePlayerAuthority(runtime)) return retireNetworkPlayerInput(runtime);
  const actor = getLocalActor(runtime);
  const ports = createLocalPorts(runtime, actor);
  const game = runtime.state.game;
  stopKeyboardMovement(runtime, actor, ports);
  if (game.休息定时器 != null) ports.clearRestTimer(actor, game.休息定时器);
  game.休息定时器 = null;
  if (actor.isResting) ports.stopRestLocalActor(actor);
  // Only input and rest ownership are released; player locks and statuses are untouched.
}

function bindKeyboardFocusCleanup(runtime) {
  let focus = keyboardFocusByRuntime.get(runtime);
  if (focus) return focus;
  focus = { heldKeys: new Set(), retiredKeys: new Set() };
  keyboardFocusByRuntime.set(runtime, focus);
  const stops = [];
  const on = (target, type, listener, options) => {
    if (!target) return;
    const stop = runtime.dom.on(target, type, listener, options);
    stops.push(typeof stop === 'function' ? stop : () => runtime.dom.off?.(target, type, listener, options));
  };
  const quarantineHeldKeys = () => {
    for (const key of focus.heldKeys) focus.retiredKeys.add(key);
    focus.heldKeys.clear();
  };
  // A native modal can swallow UP without blurring the window. Do not stop/retire from this
  // observer: loop replacement may deliberately preserve directions, and retirement is in flight.
  stops.push(onNetworkPlayerInputRetired(runtime, quarantineHeldKeys));
  on(
    runtime.platform.document,
    'keydown',
    (event) => {
      if (typeof event.key !== 'string' || !hasNativePlayerAuthority(runtime)) return;
      const key = event.key.toLowerCase(),
        wait = (runtime.state.game.游戏设置.热键绑定.等待 || ' ').toLowerCase();
      if (!keyboardDirections[key] && key !== wait) return;
      // See the real DOWN before a text box/modal can swallow its bubble phase. This only
      // records a held-key quarantine; native life, text entry and modal keys keep their action.
      if (
        isNativePlayerInputBlocked(runtime) ||
        isEditableKeyboardEvent(runtime, event) ||
        event.target?.closest?.('[role="dialog"], [aria-modal="true"]') ||
        runtime.platform.document.activeElement?.closest?.('[role="dialog"], [aria-modal="true"]')
      )
        focus.retiredKeys.add(key);
    },
    { capture: true },
  );
  const retire = () => {
    quarantineHeldKeys();
    stopKeyboardHolds(runtime);
  };
  on(runtime.platform.window, 'blur', retire);
  on(runtime.platform.document, 'visibilitychange', () => {
    if (runtime.platform.document.hidden === true) retire();
  });
  runtime.onDispose?.(() => {
    for (const stop of stops) stop();
    focus.heldKeys.clear();
    focus.retiredKeys.clear();
  });
  return focus;
}

function releaseEditableKeyboardInput(runtime, event) {
  const key = event.key.toLowerCase();
  const direction = keyboardDirections[key];
  const game = runtime.state.game;
  const waitKey = (game.游戏设置.热键绑定.等待 || ' ').toLowerCase();
  if (!direction && key !== waitKey) return;
  const actor = getLocalActor(runtime);
  const ports = createLocalPorts(runtime, actor);
  if (key === waitKey) {
    if (game.休息定时器 != null) ports.clearRestTimer(actor, game.休息定时器);
    game.休息定时器 = null;
    if (actor.isResting) ports.stopRestLocalActor(actor);
    // A text-input release must never turn a cancelled rest hold into a short WAIT.
  }
  if (direction && runtime.state.input.移动状态[direction]) {
    runtime.state.input.移动状态[direction] = false;
    stopKeyboardMovement(runtime, actor, ports);
  }
}

function requireLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Keyboard controls require an explicit actor');
  if (actor !== getLocalActor(runtime)) {
    throw new TypeError('Keyboard controls only have the existing local-player capability');
  }
  return actor;
}

function createLocalPorts(runtime, actor, current = null) {
  function assertActor(target) {
    if (target !== actor) throw new TypeError('Local keyboard controls received a foreign actor');
  }

  return {
    get game() {
      return runtime.state.game;
    },
    get input() {
      return runtime.state.input;
    },
    get move() {
      const move = runtime.rules.movement.移动玩家;
      return (target, ...args) => {
        assertActor(target);
        if (current && !current()) return false;
        const timedStep = current && args[2] === false &&
          !targetsFence(runtime, movementInputPosition(target), args[0], args[1]);
        const moved = move.call(void 0, ...args);
        if (timedStep && moved !== false)
          runtime.state.input.上次移动 = runtimeDateNow(runtime);
        return moved;
      };
    },
    get movementSteps() {
      const movementSteps = runtime.rules.movement.获取实际移动步数;
      return (target) => {
        assertActor(target);
        return movementSteps.call(void 0);
      };
    },
    scheduleRest(target) {
      assertActor(target);
      if (current && !current()) return;
      const setTimeout = runtime.platform.setTimeout;
      const startRest = runtime.rules.rest.开始休息;
      const timer = scheduleNetworkPlayerInput(runtime, 'timeout', startRest, 500, setTimeout);
      if (!current || current()) runtime.state.game.休息定时器 = timer;
      else cancelNetworkPlayerInput(runtime, 'timeout', timer);
    },
    get clearRestTimer() {
      const clearTimeout = runtime.platform.clearTimeout;
      return (target, timer) => {
        assertActor(target);
        if (cancelNetworkPlayerInput(runtime, 'timeout', timer)) return;
        return clearTimeout.call(void 0, timer);
      };
    },
    waitLocalActor(target) {
      assertActor(target);
      if (current && !current()) return;
      return runtime.rules.rest.玩家等待.call(void 0, false, target);
    },
    stopRestLocalActor(target) {
      assertActor(target);
      if (current && !current()) return;
      return runtime.rules.rest.停止休息.call(void 0);
    },
    clearMovementStartTimer(target) {
      assertActor(target);
      if (current && !current()) return;
      const clearTimeout = runtime.platform.clearTimeout;
      if (cancelNetworkPlayerInput(runtime, 'timeout', runtime.state.input.开始移动定时器)) return;
      return clearTimeout.call(void 0, runtime.state.input.开始移动定时器);
    },
    scheduleMovementStart(target) {
      assertActor(target);
      if (current && !current()) return;
      const setTimeout = runtime.platform.setTimeout;
      const startMovement = runtime.rules.input.开始移动;
      const delay = current
        ? Math.max(runtime.state.input.首次移动延迟 ?? 250, runtime.state.input.移动间隔 ?? 100)
        : 250;
      const timer = scheduleNetworkPlayerInput(runtime, 'timeout', startMovement, delay, setTimeout);
      if (!current || current()) runtime.state.input.开始移动定时器 = timer;
      else cancelNetworkPlayerInput(runtime, 'timeout', timer);
    },
    get stopMovement() {
      const stopMovement = runtime.rules.input.停止移动;
      return (target) => {
        assertActor(target);
        if (current && !current()) return;
        return stopMovement.call(void 0, target);
      };
    },
    keepOtherDirections: current !== null,
    immediateKeyMovement: current !== null,
    setMovementKey:
      current &&
      ((event, direction, pressed) =>
        setNativeMovementKey(runtime.state.input.移动状态, event, direction, pressed)),
  };
}

function localPorts(runtime, actor) {
  const localActor = requireLocalActor(runtime, actor);
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createLocalPorts(runtime, localActor));
  return portsByRuntime.get(runtime);
}

/** Keyboard events are a local UI entry; the feature still receives and validates its actor. */
export function handleLocalPlayerKeyboardDown(runtime, event) {
  if (isNativePlayerInputBlocked(runtime)) return true;
  if (
    hasNativePlayerAuthority(runtime) &&
    event.repeat &&
    event.key.toLowerCase() === (runtime.state.game.游戏设置.热键绑定.等待 || ' ').toLowerCase()
  ) {
    event.preventDefault();
    return true;
  }
  const actor = getLocalActor(runtime);
  const ports = hasNativePlayerAuthority(runtime)
    ? createLocalPorts(runtime, actor, captureNetworkPlayerInput(runtime))
    : localPorts(runtime, actor);
  return handlePlayerKeyboardDown(actor, event, ports);
}

export function handleLocalPlayerKeyboardUp(runtime, event) {
  if (releaseBlockedNetworkPlayerKey(runtime, event)) return true;
  const actor = getLocalActor(runtime);
  const ports = hasNativePlayerAuthority(runtime)
    ? createLocalPorts(runtime, actor, captureNetworkPlayerInput(runtime))
    : localPorts(runtime, actor);
  return handlePlayerKeyboardUp(actor, event, ports);
}

export function bindKeyboardDownWithRuntime(runtime) {
  const focus = bindKeyboardFocusCleanup(runtime);
  runtime.dom.on(runtime.platform.document, 'keydown', (e) => {
    if (!e.key) return;
    const key = e.key.toLowerCase();
    const editable = isEditableKeyboardEvent(runtime, e);
    if (!editable && focus.retiredKeys.has(key)) {
      // Returning to the window does not re-arm a key still physically held outside it.
      if (e.repeat) {
        e.preventDefault();
        return;
      }
      focus.retiredKeys.delete(key);
    }
    if (isNativePlayerInputBlocked(runtime)) {
      // A private settings pause blocks gameplay keys, not closing its own UI.
      // This branch sends no game intent and never releases the server's locks.
      if (e.key === 'Escape' && isNativePlayerInputPaused(runtime)) {
        const settings = runtime.platform.document.getElementById('设置窗口遮罩');
        if (settings?.classList.contains('显示')) {
          e.preventDefault();
          runtime.rules.settings.关闭设置窗口.call(void 0);
          return;
        }
        const gameMenu = runtime.platform.document.getElementById('设置菜单');
        if (gameMenu && gameMenu.classList.contains('显示')) {
          e.preventDefault();
          runtime.rules.settings.关闭设置菜单.call(void 0);
        }
      }
      return;
    }
    if (runtime.state.ui.死亡界面已显示) return;
    if (e.key === 'Escape') {
      const settingsOverlay = runtime.platform.document.getElementById('设置窗口遮罩');
      const backpackWindow = runtime.platform.document.querySelector('.背包弹窗');

      if (settingsOverlay && settingsOverlay.classList.contains('显示')) {
        e.preventDefault();
        runtime.rules.settings.关闭设置窗口.call(void 0);
        return;
      }

      const gameMenu = runtime.platform.document.getElementById('设置菜单');
      if (gameMenu && gameMenu.classList.contains('显示')) {
        e.preventDefault();
        runtime.rules.settings.关闭设置菜单.call(void 0);
        return;
      }
      const attributeEditorOverlay = runtime.platform.document.getElementById('编辑器属性面板遮罩');
      if (attributeEditorOverlay && attributeEditorOverlay.style.display === 'block') {
        e.preventDefault();
        runtime.rules.editor.关闭属性编辑器.call(void 0);
        return;
      }
      if (backpackWindow && backpackWindow.classList.contains('显示中')) {
        e.preventDefault();
        runtime.rules.inventory.切换背包显示.call(void 0);
        return;
      }

      if (runtime.state.render.大地图状态.可见) {
        e.preventDefault();
        runtime.rules.worldMap.关闭大地图.call(void 0);
        return;
      }

      const inGameStates = ['游戏中', '编辑器游玩', '图鉴', '地图编辑器'];
      if (inGameStates.includes(runtime.state.game.游戏状态)) {
        e.preventDefault();
        runtime.rules.inventory.打开游戏内设置.call(void 0);
        return;
      }
    }
    if (editable) return;
    if (runtime.state.game.游戏状态 === '地图编辑器') {
      const editorHotkeys = runtime.state.game.游戏设置.热键绑定;
      const key = e.key.toLowerCase();

      if (e.key === editorHotkeys.编辑器确认) {
        e.preventDefault();
        if (runtime.platform.document.getElementById('编辑器属性面板遮罩').style.display === 'block') {
          runtime.platform.document.getElementById('保存属性按钮').click();
        } else if (runtime.platform.document.getElementById('全局设置窗口').style.display === 'block') {
          runtime.platform.document.getElementById('保存全局设置按钮').click();
        }
      } else if (key === editorHotkeys.编辑器游玩.toLowerCase()) {
        runtime.rules.editor.从当前位置开始游玩.call(void 0);
      } else if (key === editorHotkeys.编辑器删除工具.toLowerCase()) {
        runtime.rules.editor.设置编辑器选中项.call(void 0, {
          名称: '删除工具',
          图标: runtime.state.render.图标映射.删除,
          类型: '工具',
        });
        runtime.rules.notifications.显示通知.call(void 0, '已选中: 删除工具', '信息');
      } else if (runtime.state.editor.编辑器状态.当前选中?.名称 === '扳手' && ['1', '2', '3'].includes(key)) {
        runtime.state.editor.当前扳手快捷槽 = key;
        runtime.rules.notifications.显示通知.call(void 0, `扳手已切换到快捷槽 ${key}`, '信息');
      } else if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (key === editorHotkeys.编辑器撤销.toLowerCase()) {
          if (e.shiftKey) {
            runtime.rules.editorHistory.redoEditorAction.call(void 0);
          } else {
            runtime.rules.editorHistory.undoEditorAction.call(void 0);
          }
          return;
        }
        if (key === editorHotkeys.编辑器重做.toLowerCase()) {
          runtime.rules.editorHistory.redoEditorAction.call(void 0);
          return;
        }
      }
    }
    // Ctrl/Meta/Alt chords belong to the browser and OS (Ctrl+U view source, Ctrl+C copy, Ctrl+Z
    // undo); v1535 also ran the bare key's game action, so Ctrl+U killed the player and Ctrl+Z
    // exported a save (bugfix audit keyboard-command-chords). Editor chords are handled above.
    if (runtime.state.render.动画帧运行过 && !(e.ctrlKey || e.metaKey || e.altKey)) {
      const playerAction = handleLocalPlayerKeyboardDown(runtime, e);
      if (
        playerAction &&
        (keyboardDirections[key] || key === (runtime.state.game.游戏设置.热键绑定.等待 || ' ').toLowerCase())
      )
        focus.heldKeys.add(key);
      if (playerAction === 'repeated') return;
      if (!playerAction && runtime.data.功能键映射[e.key.toLowerCase()]) {
        runtime.data.功能键映射[e.key.toLowerCase()]();
      } else if (!playerAction && e.key === 'Escape' && runtime.state.ui.界面可见性.背包) {
        runtime.rules.inventory.切换背包显示.call(void 0);
      }
    }
  });
}

const worldMapStates = ['游戏中', '编辑器游玩', '地图编辑器', '图鉴'];

export function bindKeyboardUpWithRuntime(runtime) {
  const focus = bindKeyboardFocusCleanup(runtime);
  runtime.dom.on(runtime.platform.document, 'keyup', (e) => {
    if (!e.key) return;
    const key = e.key.toLowerCase();
    focus.heldKeys.delete(key);
    focus.retiredKeys.delete(key);
    if (isEditableKeyboardEvent(runtime, e)) {
      releaseEditableKeyboardInput(runtime, e);
      return;
    }
    if (releaseBlockedNetworkPlayerKey(runtime, e)) return;
    if (runtime.state.ui.死亡界面已显示) return;
    const directionHandled = handleLocalPlayerKeyboardUp(runtime, e);
    // The world map only exists inside a level; v1535 also opened it over the main menu.
    if (
      !directionHandled &&
      !(e.ctrlKey || e.metaKey || e.altKey) &&
      worldMapStates.includes(runtime.state.game.游戏状态) &&
      e.key.toLowerCase() === (runtime.state.game.游戏设置.热键绑定.大地图 || 'm').toLowerCase()
    ) {
      e.preventDefault();
      if (runtime.state.render.大地图状态.可见) {
        runtime.rules.worldMap.关闭大地图.call(void 0);
      } else {
        runtime.rules.worldMap.打开大地图.call(void 0);
      }
    }
  });
}
