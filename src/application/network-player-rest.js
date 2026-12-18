import { getLocalActor } from './actor-directory.js';
import { createNetworkRestLoop } from '../features/player/network-rest-loop.js';
import { runtimeDateNow } from './runtime-clock.js';
import {
  cancelNetworkPlayerInput,
  captureNetworkPlayerInput,
  hasNativePlayerAuthority,
  isNativePlayerInputBlocked,
  onNetworkPlayerInputRetired,
  scheduleNetworkPlayerInput,
} from './network-player-lifecycle.js';

const loops = new WeakMap();
const installed = new WeakSet();

function installRestInputHooks(runtime) {
  if (installed.has(runtime)) return;
  installed.add(runtime);
  const stops = [];
  const on = (event, listener) => {
    const off = runtime.events?.on?.(event, listener);
    if (typeof off === 'function') stops.push(off);
  };
  stops.push(onNetworkPlayerInputRetired(runtime, () => stopNetworkPlayerRest(runtime)));
  on('network:outgoing', ({ event, args } = {}) => {
    const loop = loops.get(runtime);
    const action = args?.[0];
    if (!loop || event !== 'playerAction') return;
    if (loop.sending && action?.type === 'wait') loop.identifySent(action.seq);
    else stopNetworkPlayerRest(runtime);
  });
  on('protocol:rejected', ({ seq } = {}) => loops.get(runtime)?.reject(seq));
  runtime.onDispose?.(() => {
    stopNetworkPlayerRest(runtime);
    for (const off of stops) off();
  });
}

/** Native clients may hold WAIT; relay clients retain the existing offline-only rest policy. */
export function startNetworkPlayerRest(runtime, actor) {
  if (actor !== getLocalActor(runtime)) throw new TypeError('Network rest requires the local actor');
  if (!hasNativePlayerAuthority(runtime) || isNativePlayerInputBlocked(runtime)) return false;
  if (loops.has(runtime)) return false;
  installRestInputHooks(runtime);
  const current = captureNetworkPlayerInput(runtime);
  const session = runtime.session;
  const game = runtime.state.game;
  const initialTimer = game.休息定时器;
  let scheduledTimer = null;
  const loop = createNetworkRestLoop(actor, {
    isCurrent: () =>
      current() &&
      runtime.session === session &&
      runtime.state.game === game &&
      getLocalActor(runtime) === actor &&
      hasNativePlayerAuthority(runtime) &&
      !isNativePlayerInputBlocked(runtime),
    isRestDisabled: () => Boolean(runtime.state.game.自定义全局设置.禁用休息),
    interval: () => runtime.state.input.移动间隔,
    now: () => runtimeDateNow(runtime),
    lastSequence: () => session.protocol.lastSeq,
    isPending: (seq) => session.protocol.isPending(seq),
    sendWait: () => runtime.rules.rest.玩家等待.call(void 0, true, actor),
    notify: (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
    schedule(callback, delay) {
      const handle = scheduleNetworkPlayerInput(
        runtime,
        'timeout',
        () => {
          if (game.休息定时器 === handle) game.休息定时器 = null;
          callback();
        },
        delay,
      );
      scheduledTimer = handle;
      game.休息定时器 = handle;
      return handle;
    },
    cancel(handle) {
      if (!cancelNetworkPlayerInput(runtime, 'timeout', handle))
        runtime.platform.clearTimeout.call(void 0, handle);
      if (runtime.state.game.休息定时器 === handle) runtime.state.game.休息定时器 = null;
    },
    onStop(began) {
      if (loops.get(runtime) === loop) {
        loops.delete(runtime);
        if (began && (game.休息定时器 === scheduledTimer || game.休息定时器 === initialTimer))
          game.休息定时器 = null;
      }
    },
  });
  loops.set(runtime, loop);
  if (!loop.start()) {
    loop.stop();
    return false;
  }
  return true;
}

export function stopNetworkPlayerRest(runtime) {
  const loop = loops.get(runtime);
  return loop ? loop.stop() : false;
}
