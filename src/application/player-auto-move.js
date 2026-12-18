import { startPlayerAutoMove, stopPlayerAutoMove } from '../features/player/auto-move-workflow.js';
import { getLocalActor } from './actor-directory.js';
import { MOVE_ROUTE_ORIGIN_CAPABILITY } from '../features/network/action-parity.js';
import { startNetworkAutoRoute, stopNetworkAutoRoute } from './network-auto-route.js';
import {
  cancelNetworkPlayerInput,
  captureNetworkPlayerInput,
  hasNativePlayerAuthority,
  isNativePlayerInputBlocked,
  scheduleNetworkPlayerInput,
} from './network-player-lifecycle.js';

const portsByRuntime = new WeakMap();
const nativeMovesByRuntime = new WeakMap();

function retireNativeMove(coordinator, pending, confirmed = false) {
  if (coordinator.pending !== pending) return;
  coordinator.pending = null;
  pending.resolve(confirmed);
}

function currentNativeMove(runtime, coordinator, pending) {
  // Cancelling/replacing input cannot make an already-emitted packet cease to be outstanding.
  // Connection/snapshot events retire the gate; its old input lease controls consumption only.
  return (
    coordinator.pending === pending &&
    runtime.session === pending.session &&
    pending.session.protocol === pending.protocol &&
    getLocalActor(runtime) === pending.actor
  );
}

function settleNativeMove(runtime, coordinator, pending) {
  if (coordinator.pending !== pending) return;
  if (!currentNativeMove(runtime, coordinator, pending)) {
    retireNativeMove(coordinator, pending);
    return;
  }
  // Even a synchronous rejection cannot release this slot while the original send is unwinding.
  if (pending.sending || pending.sent === null) return;
  if (pending.sent !== true || pending.retryable) retireNativeMove(coordinator, pending, null);
  else if (pending.rejected) retireNativeMove(coordinator, pending);
  else if (
    pending.acknowledged &&
    (pending.deferredRevision === null || pending.protocol.revision >= pending.deferredRevision)
  ) {
    const travelledX = pending.actor.position.x - pending.origin.x,
      travelledY = pending.actor.position.y - pending.origin.y;
    const steps = pending.dx !== 0 ? travelledX * pending.dx : travelledY * pending.dy;
    retireNativeMove(
      coordinator,
      pending,
      pending.current() &&
        Number.isSafeInteger(steps) &&
        steps > 0 &&
        steps <= pending.maxSteps &&
        travelledX === pending.dx * steps &&
        travelledY === pending.dy * steps,
    );
  }
}

/** One runtime/session-owned native auto intent. Replacing the route does not admit a second
 * outstanding packet; a stopped route's eventual receipt cannot consume a newer route's head. */
function nativeMoveCoordinator(runtime) {
  let coordinator = nativeMovesByRuntime.get(runtime);
  if (coordinator) return coordinator;
  coordinator = { pending: null };
  nativeMovesByRuntime.set(runtime, coordinator);
  const off = [];
  const on = (event, listener) => {
    const stop = runtime.events.on(event, listener);
    if (typeof stop === 'function') off.push(stop);
  };
  on('network:outgoing', ({ event, args } = {}) => {
    const pending = coordinator.pending,
      action = args?.[0];
    if (
      !pending ||
      !pending.sending ||
      pending.seq !== null ||
      !currentNativeMove(runtime, coordinator, pending) ||
      !pending.current() ||
      event !== 'playerAction' ||
      action?.type !== 'move' ||
      action.seq !== pending.expectedSeq ||
      action.dx !== pending.dx ||
      action.dy !== pending.dy ||
      action.steps !== pending.maxSteps ||
      !Number.isSafeInteger(action.seq) ||
      action.seq <= 0
    )
      return;
    pending.seq = action.seq;
    pending.action = action;
  });
  on('protocol:rejected', ({ seq, action, code } = {}) => {
    const pending = coordinator.pending;
    if (
      !pending ||
      !currentNativeMove(runtime, coordinator, pending) ||
      seq !== pending.seq ||
      action !== pending.action ||
      action?.type !== 'move'
    )
      return;
    pending.rejected = true;
    pending.retryable = code === 'QUEUE_FULL';
    settleNativeMove(runtime, coordinator, pending);
  });
  on('network:incoming', ({ event, args } = {}) => {
    const pending = coordinator.pending,
      receipt = args?.[0];
    // GameSession invokes this after validation/settlement, never for unknown or foreign ACKs.
    if (
      !pending ||
      event !== 'actionAck' ||
      !currentNativeMove(runtime, coordinator, pending) ||
      pending.seq === null ||
      receipt?.seq !== pending.seq ||
      receipt.protocol !== 2 ||
      pending.protocol.isPending(pending.seq)
    )
      return;
    pending.acknowledged = true;
    if (receipt.deferred === true && Number.isSafeInteger(receipt.rev)) pending.deferredRevision = receipt.rev;
    settleNativeMove(runtime, coordinator, pending);
  });
  on('protocol:state', () => {
    const pending = coordinator.pending;
    if (pending) settleNativeMove(runtime, coordinator, pending);
  });
  const retire = () => {
    if (coordinator.pending) retireNativeMove(coordinator, coordinator.pending);
  };
  for (const event of ['protocol:reset', 'protocol:snapshot', 'session:connecting', 'session:disconnected'])
    on(event, retire);
  on('protocol:gap', (data) => {
    if (data?.full !== false) retire();
  });
  runtime.onDispose(() => {
    retire();
    for (const stop of off) stop();
    nativeMovesByRuntime.delete(runtime);
  });
  return coordinator;
}

function moveToNativeNode(runtime, actor, current, target) {
  if (!current()) return Promise.resolve(false);
  const coordinator = nativeMoveCoordinator(runtime);
  if (coordinator.pending && !currentNativeMove(runtime, coordinator, coordinator.pending))
    retireNativeMove(coordinator, coordinator.pending);
  if (coordinator.pending) return Promise.resolve(null);
  const dx = target.x - actor.position.x,
    dy = target.y - actor.position.y;
  if (
    Math.abs(dx) + Math.abs(dy) !== 1 ||
    !Number.isSafeInteger(target.steps) ||
    target.steps < 1 ||
    target.steps > 512
  )
    return Promise.resolve(false);
  const session = runtime.session,
    protocol = session.protocol;
  let resolve;
  const result = new Promise((complete) => {
    resolve = complete;
  });
  const pending = {
    actor,
    session,
    protocol,
    current,
    resolve,
    x: target.x,
    y: target.y,
    origin: { x: actor.position.x, y: actor.position.y },
    maxSteps: target.steps,
    dx,
    dy,
    expectedSeq: protocol.lastSeq + 1,
    seq: null,
    action: null,
    sending: true,
    sent: null,
    rejected: false,
    acknowledged: false,
    deferredRevision: null,
  };
  coordinator.pending = pending;
  let sent;
  try {
    // Keep the real movement-entry bridge. The optional fifth argument belongs to an
    // explicitly bounded automatic route; ordinary horse/shoes/ice input never supplies it.
    sent = runtime.rules.movement.移动玩家.call(void 0, dx, dy, false, 1, { maxSteps: target.steps });
  } catch (error) {
    pending.sending = false;
    retireNativeMove(coordinator, pending);
    return Promise.reject(error);
  }
  pending.sending = false;
  Promise.resolve(sent).then(
    (accepted) => {
      if (coordinator.pending !== pending) return;
      pending.sent = accepted === true && pending.seq !== null;
      settleNativeMove(runtime, coordinator, pending);
    },
    (error) => {
      if (coordinator.pending !== pending) return;
      retireNativeMove(coordinator, pending);
      try {
        runtime.platform.console?.warn?.('联机自动移动提交失败', error);
      } catch {}
    },
  );
  return result;
}

function requireLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Auto-move requires an explicit actor');
  if (actor !== getLocalActor(runtime)) {
    throw new TypeError('Auto-move only has the existing local-player capability');
  }
  return actor;
}

function createLocalPorts(runtime, actor, current = null) {
  function assertActor(target) {
    if (target !== actor) throw new TypeError('Local auto-move received a foreign actor');
  }

  return {
    ...(current
      ? {
          isCurrent: current,
          moveToAuthoritativeNode(target, point) {
            assertActor(target);
            return moveToNativeNode(runtime, target, current, point);
          },
          reportMovementError(error) {
            try {
              runtime.platform.console?.warn?.('联机自动移动已停止', error);
            } catch {}
          },
        }
      : {}),
    getMoveQueue(target) {
      assertActor(target);
      if (current && !current()) return [];
      return runtime.state.game.moveQueue;
    },
    setMoveQueue(target, queue) {
      assertActor(target);
      if (current && !current()) return;
      runtime.state.game.moveQueue = queue;
    },
    getIsAutoMoving(target) {
      assertActor(target);
      return runtime.state.game.isAutoMoving;
    },
    setIsAutoMoving(target, value) {
      assertActor(target);
      if (current && !current()) return;
      runtime.state.game.isAutoMoving = value;
    },
    getMovementInterval(target) {
      assertActor(target);
      return runtime.state.input.移动间隔;
    },
    getMovementSteps(target) {
      assertActor(target);
      return runtime.rules.movement.获取实际移动步数.call(void 0);
    },
    captureRoute(target) {
      assertActor(target);
      const { player, world, game } = runtime.state;
      const floor = world?.当前层数, dungeon = world?.地牢, online = runtime.state.network?.联机模式;
      return () => !runtime.disposed && runtime.state.game === game && runtime.state.player === player &&
        runtime.state.world === world && world?.当前层数 === floor && world?.地牢 === dungeon &&
        runtime.state.network?.联机模式 === online && getLocalActor(runtime) === actor;
    },
    move(target, ...args) {
      assertActor(target);
      if (current && !current()) return false;
      return runtime.rules.movement.移动玩家.call(void 0, ...args);
    },
    get scheduleInterval() {
      const setInterval = runtime.platform.setInterval;
      return (target, callback, delay) => {
        assertActor(target);
        if (current && !current()) return null;
        return scheduleNetworkPlayerInput(runtime, 'interval', callback, delay, setInterval);
      };
    },
    clearInterval(target, timer) {
      assertActor(target);
      if (cancelNetworkPlayerInput(runtime, 'interval', timer)) return;
      return runtime.platform.clearInterval.call(void 0, timer);
    },
  };
}

function localPorts(runtime, actor) {
  const localActor = requireLocalActor(runtime, actor);
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createLocalPorts(runtime, localActor));
  return portsByRuntime.get(runtime);
}

export function stopLocalPlayerAutoMove(runtime, actor) {
  requireLocalActor(runtime, actor);
  stopNetworkAutoRoute(runtime);
  return stopPlayerAutoMove(actor, localPorts(runtime, actor));
}

export function startLocalPlayerAutoMove(runtime, actor) {
  requireLocalActor(runtime, actor);
  if (isNativePlayerInputBlocked(runtime)) return Promise.resolve(false);
  if (hasNativePlayerAuthority(runtime) && runtime.session.hasCapability?.(MOVE_ROUTE_ORIGIN_CAPABILITY))
    return Promise.resolve(startNetworkAutoRoute(runtime, actor));
  if (hasNativePlayerAuthority(runtime))
    return startPlayerAutoMove(actor, createLocalPorts(runtime, actor, captureNetworkPlayerInput(runtime)));
  return startPlayerAutoMove(actor, localPorts(runtime, actor));
}

export function stopCurrentLocalPlayerAutoMove(runtime) {
  return stopLocalPlayerAutoMove(runtime, getLocalActor(runtime));
}

export function startCurrentLocalPlayerAutoMove(runtime) {
  return startLocalPlayerAutoMove(runtime, getLocalActor(runtime));
}
