import { getLocalActor } from './actor-directory.js';
import { STATE_BUNDLE_CAPABILITY } from '../features/network/state-messages.js';

const lifecycles = new WeakMap();
const schedules = {
  timeout: ['setTimeout', 'clearTimeout'],
  frame: ['requestAnimationFrame', 'cancelAnimationFrame'],
  interval: ['setInterval', 'clearInterval'],
};

function negotiated(runtime) {
  return (
    runtime.session?.protocol?.enabled === true &&
    runtime.session?.hasCapability?.(STATE_BUNDLE_CAPABILITY) === true
  );
}

function cancel(runtime, method, handle) {
  if (handle == null) return;
  try {
    runtime.platform[method]?.call(void 0, handle);
  } catch (error) {
    // Retirement already invalidated the callback; failed cancellation cannot restore its lease.
    try {
      runtime.platform.console?.warn?.('联机输入回调取消失败', error);
    } catch {}
  }
}

function cancelTask(runtime, lifecycle, task) {
  if (!task.active) return;
  task.active = false;
  lifecycle.tasks.delete(task);
  cancel(runtime, schedules[task.kind][1], task.handle);
}

function retireInput(runtime, lifecycle, preserveDirections = false) {
  const wasRetiring = lifecycle.retiring;
  lifecycle.retiring = true;
  try {
    lifecycle.inputEpoch++;
    const tasks = [...lifecycle.tasks];
    for (const task of tasks) cancelTask(runtime, lifecycle, task);
    const input = runtime.state.input,
      game = runtime.state.game;
    const fields = [
      [input, '开始移动定时器', 'timeout'],
      [input, '单击移动定时器', 'timeout'],
      [input, '移动定时器', null],
      [input, '等待触摸定时器', 'timeout'],
      [input, '互动按钮长按定时器', 'timeout'],
      [input, 'swipeMoveInterval', 'interval'],
      [game, '休息定时器', 'timeout'],
    ];
    for (const [owner, field, kind] of fields) {
      const handle = owner[field];
      owner[field] = null;
      if (handle == null || tasks.some((task) => task.handle === handle && (!kind || task.kind === kind)))
        continue;
      // The historical movement field stores either a timeout or a RAF handle.
      // Tracked callbacks above retain the exact kind; older/untracked handles need both cancellations.
      if (!kind) {
        cancel(runtime, 'clearTimeout', handle);
        cancel(runtime, 'cancelAnimationFrame', handle);
      } else cancel(runtime, schedules[kind][1], handle);
    }
    if (!preserveDirections) input.移动状态 = { up: false, down: false, left: false, right: false };
    input.长按移动 = false;
    input.互动按钮触摸移动 = false;
    input.互动按钮长按已触发 = false;
    game.moveQueue = [];
    game.isAutoMoving = false;
    game.isSwiping = false;
    getLocalActor(runtime).isResting = false;
    // These are client input fields only. Never clear the server's attributes/status/movement locks.
    for (const listener of [...lifecycle.retireListeners]) {
      try {
        listener();
      } catch (error) {
        try {
          runtime.platform.console?.warn?.('联机输入界面清理失败', error);
        } catch {}
      }
    }
  } finally {
    lifecycle.retiring = wasRetiring;
  }
}

export function installNetworkPlayerLifecycle(runtime) {
  let lifecycle = lifecycles.get(runtime);
  if (lifecycle) return lifecycle;
  lifecycle = {
    authority: null,
    downed: false,
    inputEpoch: 0,
    tasks: new Set(),
    retireListeners: new Set(),
    pauses: new Set(),
    retiring: false,
    disposed: false,
  };
  lifecycles.set(runtime, lifecycle);
  const off = [];
  const on = (event, listener) => {
    const stop = runtime.events?.on?.(event, listener);
    if (typeof stop === 'function') off.push(stop);
  };
  on('network:outgoing', ({ event } = {}) => {
    // GameSession has already negotiated the server's capability before sending this packet.
    // Its reset clears capabilities before emitting protocol:reset, so retain this private marker.
    if (event === 'clientCapabilities' && negotiated(runtime)) lifecycle.authority = runtime.session;
  });
  const retire = () => {
    if (lifecycle.authority !== null && lifecycle.authority === runtime.session)
      retireInput(runtime, lifecycle);
  };
  for (const event of ['protocol:reset', 'session:connecting', 'session:disconnected'])
    on(event, retire);
  on('protocol:gap', (data) => {
    if (data?.full !== false) retire();
  });
  on('protocol:synchronized', () => {
    // Only a successfully applied legacy snapshot may release native authority.
    // network:incoming and legacy protocol:snapshot precede fallible application handlers.
    if (runtime.session?.ready !== false && !negotiated(runtime)) {
      lifecycle.authority = null;
      lifecycle.downed = false;
    }
  });
  runtime.onDispose?.(() => {
    lifecycle.disposed = true;
    for (const pause of lifecycle.pauses) pause.active = false;
    lifecycle.pauses.clear();
    retireInput(runtime, lifecycle);
    for (const stop of off) stop();
    lifecycle.retireListeners.clear();
  });
  return lifecycle;
}

/** Native authority remains in force while its retained session renegotiates after a disconnect. */
export function hasNativePlayerAuthority(runtime) {
  const lifecycle = installNetworkPlayerLifecycle(runtime);
  if (negotiated(runtime)) lifecycle.authority = runtime.session;
  return (
    lifecycle.authority !== null &&
    lifecycle.authority === runtime.session &&
    runtime.state.network?.联机模式 === true
  );
}

export function isNativePlayerInputBlocked(runtime) {
  if (!hasNativePlayerAuthority(runtime)) return false;
  const lifecycle = lifecycles.get(runtime);
  return (
    lifecycle.disposed ||
    hasCurrentPause(runtime, lifecycle) ||
    runtime.session.ready === false ||
    lifecycle.downed ||
    runtime.state.ui.死亡界面已显示 ||
    runtime.state.game.游戏状态 === '死亡界面' ||
    runtime.state.game.游戏状态 === '胜利' ||
    !(getLocalActor(runtime).attributes.当前生命值 > 0)
  );
}

/** Only the local UI pause; callers still keep the ordinary native life/server-lock guards. */
export function isNativePlayerInputPaused(runtime) {
  return hasNativePlayerAuthority(runtime) && hasCurrentPause(runtime, lifecycles.get(runtime));
}

/** UI owners retire gestures and close callbacks without touching authoritative player fields. */
export function onNetworkPlayerInputRetired(runtime, listener) {
  if (typeof listener !== 'function') throw new TypeError('Input retirement listener is required');
  const lifecycle = installNetworkPlayerLifecycle(runtime);
  if (lifecycle.disposed) return () => {};
  lifecycle.retireListeners.add(listener);
  return () => lifecycle.retireListeners.delete(listener);
}

function pauseCurrent(runtime, lifecycle, pause) {
  return (
    pause.active && !lifecycle.disposed && pause.session === runtime.session && pause.state === runtime.state
  );
}

function hasCurrentPause(runtime, lifecycle) {
  for (const pause of lifecycle.pauses) if (pauseCurrent(runtime, lifecycle, pause)) return true;
  return false;
}

/** A local UI pause survives full hydration, but cannot be inherited by another session or menu. */
export function holdNetworkPlayerInputPause(runtime) {
  if (!hasNativePlayerAuthority(runtime)) return null;
  const lifecycle = lifecycles.get(runtime);
  if (lifecycle.disposed) return null;
  const pause = { active: true, session: runtime.session, state: runtime.state };
  lifecycle.pauses.add(pause);
  // A newly opened UI must stop already-held input, too. A full commit is already retiring it.
  if (!lifecycle.retiring) retireInput(runtime, lifecycle);
  return Object.freeze({
    current: () => pauseCurrent(runtime, lifecycle, pause),
    release: () => {
      if (!pause.active) return false;
      pause.active = false;
      lifecycle.pauses.delete(pause);
      return true;
    },
  });
}

/** A private input lease cannot be inherited by new held keys, snapshots or the same actor ID. */
export function captureNetworkPlayerInput(runtime) {
  const lifecycle = installNetworkPlayerLifecycle(runtime),
    epoch = lifecycle.inputEpoch,
    session = runtime.session,
    input = runtime.state.input,
    actor = getLocalActor(runtime),
    native = hasNativePlayerAuthority(runtime);
  return () => {
    if (lifecycle.disposed || lifecycle.inputEpoch !== epoch) return false;
    if (!hasNativePlayerAuthority(runtime)) return !native;
    return (
      runtime.session === session &&
      runtime.state.input === input &&
      getLocalActor(runtime) === actor &&
      !isNativePlayerInputBlocked(runtime)
    );
  };
}

/** Track input callbacks before negotiation too, so a subsequent native snapshot can retire them. */
export function scheduleNetworkPlayerInput(runtime, kind, callback, delay, scheduler) {
  const lifecycle = installNetworkPlayerLifecycle(runtime),
    current = captureNetworkPlayerInput(runtime),
    task = { kind, handle: null, active: true };
  lifecycle.tasks.add(task);
  try {
    task.handle = (scheduler ?? runtime.platform[schedules[kind][0]]).call(
      void 0,
      function (...args) {
        if (!task.active) return;
        if (kind !== 'interval') {
          task.active = false;
          lifecycle.tasks.delete(task);
        }
        if (!current()) {
          if (kind === 'interval') cancelTask(runtime, lifecycle, task);
          return;
        }
        return Reflect.apply(callback, this, args);
      },
      ...(kind === 'frame' ? [] : [delay]),
    );
  } catch (error) {
    task.active = false;
    lifecycle.tasks.delete(task);
    throw error;
  }
  return task.handle;
}

export function cancelNetworkPlayerInput(runtime, kind, handle) {
  const lifecycle = lifecycles.get(runtime);
  const task = [...(lifecycle?.tasks ?? [])].find((entry) => entry.kind === kind && entry.handle === handle);
  if (!task) return false;
  cancelTask(runtime, lifecycle, task);
  return true;
}

export function retireNetworkPlayerInput(runtime, { preserveDirections = false } = {}) {
  if (hasNativePlayerAuthority(runtime)) retireInput(runtime, lifecycles.get(runtime), preserveDirections);
}

/** Called only after the complete native bundle has committed, never from detached preparation. */
export function commitNetworkPlayerLifecycle(runtime, { full, downedChanged, downed }) {
  if (!hasNativePlayerAuthority(runtime)) return;
  const lifecycle = lifecycles.get(runtime);
  lifecycle.downed = downed;
  if (full || downedChanged) retireInput(runtime, lifecycle);
}

/** While down or recovering, keyup is only a release; it cannot wait, rest or run another hotkey. */
export function releaseBlockedNetworkPlayerKey(runtime, event) {
  if (!isNativePlayerInputBlocked(runtime)) return false;
  const key = event.key ?? '';
  const wait = runtime.state.game.游戏设置.热键绑定.等待 || ' ';
  if (
    ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(key.toLowerCase()) ||
    key.toLowerCase() === wait.toLowerCase()
  ) {
    retireNetworkPlayerInput(runtime);
    if (!(event.ctrlKey || event.metaKey || event.altKey)) event.preventDefault();
  }
  return true;
}
