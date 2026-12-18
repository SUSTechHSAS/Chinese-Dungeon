import { runtimeDateNow } from './runtime-clock.js';

import { controlMovement, stopControlMovement } from '../features/player/control-movement.js';
import { getLocalActor } from './actor-directory.js';
import { canQueueNativeMove } from './network-local-movement.js';
import {
  cancelNetworkPlayerInput,
  captureNetworkPlayerInput,
  hasNativePlayerAuthority,
  isNativePlayerInputBlocked,
  retireNetworkPlayerInput,
  scheduleNetworkPlayerInput,
} from './network-player-lifecycle.js';

const localPortsByRuntime = new WeakMap();

function requireLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Control movement requires an explicit actor');
  if (actor !== getLocalActor(runtime)) {
    throw new TypeError('Control movement only has the existing local-player capability');
  }
  return actor;
}

function createLocalPorts(runtime, actor) {
  function assertActor(target) {
    if (target !== actor) throw new TypeError('Local control movement received a foreign actor');
  }

  return {
    get input() {
      return runtime.state.input;
    },
    get now() {
      return () => runtimeDateNow(runtime);
    },
    get clearTimeout() {
      const clearTimeout = runtime.platform.clearTimeout;
      return (timer) => {
        if (cancelNetworkPlayerInput(runtime, 'timeout', timer)) return;
        return clearTimeout.call(void 0, timer);
      };
    },
    get move() {
      const move = runtime.rules.movement.移动玩家;
      return (target, ...args) => {
        assertActor(target);
        return move.call(void 0, ...args);
      };
    },
    get movementSteps() {
      const movementSteps = runtime.rules.movement.获取实际移动步数;
      return (target) => {
        assertActor(target);
        return movementSteps.call(void 0);
      };
    },
    get setMovementTimer() {
      const setTimeout = runtime.platform.setTimeout;
      return (callback, delay) => {
        const timer = scheduleNetworkPlayerInput(runtime, 'timeout', callback, delay, setTimeout);
        runtime.state.input.移动定时器 = timer;
        return timer;
      };
    },
    get setMovementAnimationFrame() {
      const requestAnimationFrame = runtime.platform.requestAnimationFrame;
      return (callback) => {
        const frame = scheduleNetworkPlayerInput(
          runtime,
          'frame',
          callback,
          undefined,
          requestAnimationFrame,
        );
        runtime.state.input.移动定时器 = frame;
        return frame;
      };
    },
    get cancelMovementAnimationFrame() {
      const cancelAnimationFrame = runtime.platform.cancelAnimationFrame;
      return (frame) => {
        if (cancelNetworkPlayerInput(runtime, 'frame', frame)) return;
        return cancelAnimationFrame.call(void 0, frame);
      };
    },
  };
}

function getLocalPorts(runtime, actor) {
  const localActor = requireLocalActor(runtime, actor);
  if (!localPortsByRuntime.has(runtime)) {
    localPortsByRuntime.set(runtime, createLocalPorts(runtime, localActor));
  }
  return localPortsByRuntime.get(runtime);
}

export function startLocalControlMovement(runtime, actor) {
  const localActor = requireLocalActor(runtime, actor);
  if (isNativePlayerInputBlocked(runtime)) return retireNetworkPlayerInput(runtime);
  return runtime.rules.input.控制键处理移动.call(void 0, true, localActor);
}

export function controlLocalMovement(runtime, actor, pc = false) {
  const ports = getLocalPorts(runtime, actor);
  if (isNativePlayerInputBlocked(runtime)) return retireNetworkPlayerInput(runtime);
  if (!hasNativePlayerAuthority(runtime)) return controlMovement(actor, ports, pc);
  // Replacing a hold loop retires old callbacks while retaining the currently pressed directions.
  retireNetworkPlayerInput(runtime, { preserveDirections: true });
  const guarded = Object.create(ports);
  guarded.isCurrent = captureNetworkPlayerInput(runtime);
  guarded.canQueueMove = () => canQueueNativeMove(runtime);
  // A cooldown or full movement queue must not consume a whole repeat interval.
  guarded.lastSubmittedMoveTime = () => runtime.state.input.上次移动;
  return controlMovement(actor, guarded, pc);
}

export function stopLocalControlMovement(runtime, actor) {
  requireLocalActor(runtime, actor);
  if (hasNativePlayerAuthority(runtime)) return retireNetworkPlayerInput(runtime);
  return stopControlMovement(actor, getLocalPorts(runtime, actor));
}

export function startControlMovementForRuntime(runtime) {
  return startLocalControlMovement(runtime, getLocalActor(runtime));
}

export function controlMovementForRuntime(runtime, pc = false, actor) {
  return controlLocalMovement(runtime, actor === undefined ? getLocalActor(runtime) : actor, pc);
}

export function stopControlMovementForRuntime(runtime, actor) {
  return stopLocalControlMovement(runtime, actor === undefined ? getLocalActor(runtime) : actor);
}
