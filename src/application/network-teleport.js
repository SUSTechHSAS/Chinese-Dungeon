import { getLocalActor } from './actor-directory.js';
import { TELEPORT_POINTS_CAPABILITY, teleportPointLimits } from '../features/network/teleport-state.js';
import { STATE_BUNDLE_CAPABILITY } from '../features/network/state-messages.js';
import { openTeleportMenu, closeTeleportMenu, refreshTeleportMenu } from '../ui/teleport/menu.js';
import { inspectTeleportPointSave } from '../features/teleport/points.js';
import { getWorldFloorEpoch, onWorldFloorEpochChange } from './world-floor-lifetime.js';
import {
  hasNativePlayerAuthority,
  holdNetworkPlayerInputPause,
  isNativePlayerInputPaused,
  onNetworkPlayerInputRetired,
} from './network-player-lifecycle.js';

const controllers = new WeakMap();

function ready(runtime) {
  return (
    !runtime.disposed &&
    hasNativePlayerAuthority(runtime) &&
    runtime.session?.ready !== false &&
    runtime.session?.transport?.connected !== false &&
    runtime.session?.protocol?.enabled === true &&
    runtime.session?.hasCapability?.(STATE_BUNDLE_CAPABILITY) === true &&
    runtime.session?.hasCapability?.(TELEPORT_POINTS_CAPABILITY) === true &&
    runtime.state.game.游戏状态 === '游戏中' &&
    getLocalActor(runtime).attributes.当前生命值 > 0 &&
    getLocalActor(runtime).attributes.允许移动 === 0
  );
}

function capture(runtime) {
  return {
    state: runtime.state,
    world: runtime.state.world,
    session: runtime.session,
    protocol: runtime.session.protocol,
    actor: getLocalActor(runtime),
    directory: runtime.players,
    you: runtime.state.network.本地玩家ID,
    floor: runtime.state.world.当前层数,
    epoch: getWorldFloorEpoch(runtime),
  };
}

function current(runtime, scope) {
  return (
    ready(runtime) &&
    runtime.state === scope.state &&
    runtime.state.world === scope.world &&
    runtime.session === scope.session &&
    runtime.session.protocol === scope.protocol &&
    runtime.players === scope.directory &&
    getLocalActor(runtime) === scope.actor &&
    runtime.state.network.本地玩家ID === scope.you &&
    runtime.state.world.当前层数 === scope.floor &&
    getWorldFloorEpoch(runtime) === scope.epoch
  );
}

function warning(runtime, message, error) {
  try {
    if (error) runtime.platform.console?.warn?.(message, error);
    else runtime.rules.notifications.显示通知.call(undefined, message, '警告');
  } catch {}
}

function releaseView(controller, view) {
  if (controller.view !== view) return;
  controller.view = null;
  view.pause?.release();
}

function retire(runtime, controller) {
  controller.pending = null;
  controller.execute = null;
  for (const task of controller.tasks) {
    task.active = false;
    try {
      runtime.platform[task.kind === 'frame' ? 'cancelAnimationFrame' : 'clearTimeout']?.call(
        undefined,
        task.handle,
      );
    } catch {}
  }
  controller.tasks.clear();
  const view = controller.view;
  if (!view) return;
  releaseView(controller, view);
  if (view.ports) {
    const overlay = runtime.platform.document?.getElementById('传送点遮罩');
    if (overlay) overlay.style.display = 'none';
  }
}

function schedule(runtime, controller, view, kind, callback, delay) {
  const task = { kind, handle: null, active: true };
  controller.tasks.add(task);
  task.handle = runtime.platform[kind === 'frame' ? 'requestAnimationFrame' : 'setTimeout'].call(
    undefined,
    () => {
      controller.tasks.delete(task);
      if (!task.active || controller.view !== view) return;
      task.active = false;
      if (!current(runtime, view.scope) || !view.pause?.current()) return retire(runtime, controller);
      return callback();
    },
    delay,
  );
  return task;
}

function showMenu(runtime, controller) {
  if (!ready(runtime) || controller.view || isNativePlayerInputPaused(runtime)) return;
  // Acquiring this pause retires held gestures and older menus before this new owner exists.
  const pause = holdNetworkPlayerInputPause(runtime);
  if (!pause) return;
  const view = { pause, scope: capture(runtime), closing: false, hidden: false, ports: null };
  const ports = {
    getDocument: () => runtime.platform.document,
    get teleportPoints() {
      return runtime.state.world.传送点列表 ?? [];
    },
    get commandLineMode() {
      return runtime.state.game.命令行模式开启;
    },
    requestAnimationFrame: (callback) =>
      schedule(runtime, controller, view, 'frame', () => {
        if (!view.closing) callback();
      }),
    setTimeout: (callback, delay) => schedule(runtime, controller, view, 'timeout', callback, delay),
    lockInput: () => undefined,
    unlockInput: () => {
      view.hidden = true;
      if (!controller.execute) releaseView(controller, view);
    },
    savePoint: () => saveNetworkTeleportPoint(runtime),
    deletePoint: (id) => deleteNetworkTeleportPoint(runtime, id),
    executePoint: (id) => executeNetworkTeleportPoint(runtime, id),
    refreshMenu: () => refreshNetworkTeleportMenu(runtime),
  };
  view.ports = ports;
  controller.view = view;
  try {
    return openTeleportMenu(view.scope.actor, ports);
  } catch (error) {
    retire(runtime, controller);
    warning(runtime, '联机传送菜单打开失败', error);
  }
}

function settle(runtime, controller, pending, accepted) {
  if (controller.pending !== pending) return;
  pending.outcome = accepted;
  controller.pending = null;
  if (pending.intent.command === 'execute') {
    const job = controller.execute;
    if (!accepted) {
      controller.execute = null;
      // An early rejection must still let the original close callback hide its overlay.
      // Retiring the view first would cancel that callback and leave an invisible input shield.
      if (job && (!job.view.ports || job.view.hidden)) releaseView(controller, job.view);
    } else if (job) job.acknowledged = true;
  } else if (pending.intent.command === 'open' && accepted && current(runtime, pending.scope))
    showMenu(runtime, controller);
}

function controllerFor(runtime) {
  let controller = controllers.get(runtime);
  if (controller) return controller;
  controller = { pending: null, execute: null, view: null, tasks: new Set() };
  controllers.set(runtime, controller);
  const off = [];
  const on = (event, listener) => {
    const stop = runtime.events?.on?.(event, listener);
    if (typeof stop === 'function') off.push(stop);
  };
  on('network:outgoing', ({ event, args } = {}) => {
    const pending = controller.pending,
      action = args?.[0];
    if (
      event !== 'playerAction' ||
      !pending?.sending ||
      action?.type !== 'teleportPoint' ||
      action.seq !== pending.expectedSeq ||
      action.protocol !== 2 ||
      action.command !== pending.intent.command ||
      action.id !== pending.intent.id ||
      action.name !== pending.intent.name ||
      pending.scope.protocol.isPending?.(action.seq) !== true
    )
      return;
    pending.action = action;
    if (action.command === 'execute' && controller.execute) controller.execute.actionSeq = action.seq;
  });
  on('network:incoming', ({ event, args } = {}) => {
    if (event !== 'actionAck') return;
    const pending = controller.pending,
      receipt = args?.[0];
    if (
      !pending?.action ||
      receipt?.protocol !== 2 ||
      receipt.seq !== pending.action.seq ||
      pending.scope.protocol.knows?.(receipt.seq) !== true ||
      pending.scope.protocol.isPending?.(receipt.seq) !== false
    )
      return;
    settle(runtime, controller, pending, true);
  });
  const reject = (action) => {
    const pending = controller.pending;
    if (pending?.action === action) settle(runtime, controller, pending, false);
  };
  on('protocol:rejected', ({ action } = {}) => reject(action));
  on('network:dropped', ({ event, args } = {}) => {
    if (event === 'playerAction') reject(args?.[0]);
  });
  for (const event of ['protocol:reset', 'protocol:cancelled', 'session:connecting', 'session:disconnected'])
    on(event, () => retire(runtime, controller));
  on('protocol:gap', (data) => {
    if (data?.full !== false) retire(runtime, controller);
  });
  off.push(onNetworkPlayerInputRetired(runtime, () => retire(runtime, controller)));
  off.push(onWorldFloorEpochChange(runtime, () => retire(runtime, controller)));
  runtime.onDispose?.(() => {
    retire(runtime, controller);
    for (const stop of off) stop();
    controllers.delete(runtime);
  });
  return controller;
}

function submit(runtime, controller, intent) {
  if (!ready(runtime) || controller.pending) return false;
  const pending = {
    intent,
    scope: capture(runtime),
    action: null,
    sending: true,
    expectedSeq: runtime.session.protocol.lastSeq + 1,
  };
  controller.pending = pending;
  try {
    const sent = runtime.session.emit('playerAction', intent);
    pending.sending = false;
    if (sent === false || !pending.action || pending.outcome === false) {
      settle(runtime, controller, pending, false);
      return false;
    }
    return true;
  } catch (error) {
    pending.sending = false;
    settle(runtime, controller, pending, false);
    warning(runtime, '联机传送请求发送失败', error);
    return false;
  }
}

function canRequest(runtime, controller) {
  if (!ready(runtime)) {
    warning(runtime, '联机尚未就绪，或服务器不支持传送点。');
    return false;
  }
  return (
    !controller.pending &&
    !controller.execute &&
    (controller.view !== null || !isNativePlayerInputPaused(runtime))
  );
}

export function openNetworkTeleportMenu(runtime) {
  const controller = controllerFor(runtime);
  if (controller.view || !canRequest(runtime, controller)) return false;
  return submit(runtime, controller, { type: 'teleportPoint', command: 'open' });
}

export function saveNetworkTeleportPoint(runtime) {
  const controller = controllerFor(runtime);
  if (!canRequest(runtime, controller) || controller.view?.closing) return false;
  const actor = getLocalActor(runtime),
    floor = runtime.state.world.当前层数,
    scope = capture(runtime),
    view = controller.view;
  if (
    !inspectTeleportPointSave(actor, {
      world: {
        teleportPoints: runtime.state.world.传送点列表 ?? [],
        currentFloor: floor,
        currentWeather: runtime.state.world.当前天气效果,
      },
      data: { maxTeleportPoints: runtime.data.最大传送点数量 },
      effects: {
        notify: (content, type) => runtime.rules.notifications.显示通知.call(undefined, content, type),
      },
    })
  )
    return false;
  const name = runtime.platform.prompt.call(
    undefined,
    `为传送点命名（可选，当前：第 ${floor} 层 (${actor.position.x}, ${actor.position.y})）：`,
    `第 ${floor} 层 (${actor.position.x}, ${actor.position.y})`,
  );
  if (name === null) return false;
  if (!current(runtime, scope) || (view !== null && controller.view !== view)) return false;
  if (typeof name !== 'string' || name.length > teleportPointLimits.maxName) {
    warning(runtime, `传送点名称最多 ${teleportPointLimits.maxName} 个字符。`);
    return false;
  }
  return submit(runtime, controller, { type: 'teleportPoint', command: 'save', name });
}

export function deleteNetworkTeleportPoint(runtime, id) {
  const controller = controllerFor(runtime);
  if (!canRequest(runtime, controller) || controller.view?.closing) return false;
  return submit(runtime, controller, { type: 'teleportPoint', command: 'delete', id });
}

export function closeNetworkTeleportMenu(runtime) {
  const controller = controllerFor(runtime),
    view = controller.view;
  if (!view && controller.pending?.intent.command === 'open') {
    // Closing UI cannot retract an admitted authority action, but its late ACK must not
    // open a menu the player already dismissed. The protocol still owns that action's ACK.
    controller.pending = null;
    return true;
  }
  if (!view || view.closing || !view.ports) return false;
  view.closing = true;
  return closeTeleportMenu(view.scope.actor, view.ports);
}

export function executeNetworkTeleportPoint(runtime, id) {
  const controller = controllerFor(runtime);
  if (!canRequest(runtime, controller) || controller.view?.closing) return false;
  let view = controller.view;
  if (!view) {
    const pause = holdNetworkPlayerInputPause(runtime);
    if (!pause) return false;
    view = { pause, scope: capture(runtime), ports: null, closing: true, hidden: true };
    controller.view = view;
  }
  const job = { view, id, actionSeq: null, acknowledged: false, serverSequence: null };
  controller.execute = job;
  // Submit immediately: the authority fails the current challenge before owning the original
  // 350ms non-blocking warp. An ACK acknowledges scheduling, never completed coordinates.
  if (!submit(runtime, controller, { type: 'teleportPoint', command: 'execute', id })) {
    retire(runtime, controller);
    return false;
  }
  if (view.ports) closeNetworkTeleportMenu(runtime);
  return true;
}

export function refreshNetworkTeleportMenu(runtime) {
  const controller = controllers.get(runtime),
    view = controller?.view;
  if (view?.ports && !view.closing && current(runtime, view.scope)) return refreshTeleportMenu(view.ports);
}

/** Called after private-state commit; a list update never mutates points or reopens retired UI. */
export function syncNetworkTeleportMenu(
  runtime,
  { full = false, pointsChanged = false, teleportChanged = false, teleport = null } = {},
) {
  const controller = controllers.get(runtime);
  if (!controller) return;
  if (full || (controller.view && !current(runtime, controller.view.scope)))
    return retire(runtime, controller);
  const job = controller.execute;
  if (
    teleportChanged &&
    job &&
    teleport &&
    teleport.actorId === runtime.state.network.本地玩家ID &&
    teleport.actionSeq === job.actionSeq &&
    teleport.pointId === job.id &&
    (job.serverSequence === null || teleport.sequence === job.serverSequence)
  ) {
    job.serverSequence = teleport.sequence;
    if (teleport.phase !== 'pending') {
      controller.execute = null;
      if (!job.view.ports || job.view.hidden) releaseView(controller, job.view);
    }
  }
  if (pointsChanged) refreshNetworkTeleportMenu(runtime);
}
