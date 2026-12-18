import { startPlayerRest, stopPlayerRest } from '../features/player/rest-workflow.js';
import { getLocalActor } from './actor-directory.js';
import { hasNativePlayerAuthority } from './network-player-lifecycle.js';
import { startNetworkPlayerRest, stopNetworkPlayerRest } from './network-player-rest.js';

const localPortsByRuntime = new WeakMap();

function requireLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Player rest requires an explicit actor');
  if (actor !== getLocalActor(runtime)) {
    throw new TypeError('Player rest only has the existing local-player capability');
  }
  return actor;
}

function createLocalPorts(runtime, actor) {
  function assertActor(target) {
    if (target !== actor) throw new TypeError('Local rest capability received a foreign actor');
  }

  return {
    isNetworkGame(target) {
      assertActor(target);
      return runtime.state.network.联机模式;
    },
    isDeathScreenVisible(target) {
      assertActor(target);
      return runtime.state.ui.死亡界面已显示;
    },
    isRestDisabled(target) {
      assertActor(target);
      return runtime.state.game.自定义全局设置.禁用休息;
    },
    notify(target, message, type) {
      assertActor(target);
      return runtime.rules.notifications.显示通知.call(void 0, message, type);
    },
    wait(target) {
      assertActor(target);
      return runtime.rules.rest.玩家等待.call(void 0, true, target);
    },
    schedule(target, callback) {
      assertActor(target);
      const timer = runtime.platform.setTimeout.call(void 0, callback, runtime.state.input.移动间隔);
      // Resolve the assignment target after the callback argument/RHS, just like
      // the legacy lexical binding; a timer hook may replace runtime.state.game.
      runtime.state.game.休息定时器 = timer;
    },
    cancelRestTimer(target) {
      assertActor(target);
      if (runtime.state.game.休息定时器) {
        runtime.platform.clearTimeout.call(void 0, runtime.state.game.休息定时器);
        runtime.state.game.休息定时器 = null;
      }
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

/** Existing no-argument rest commands bind only the runtime's current local actor. */
export function startLocalPlayerRest(runtime, actor) {
  requireLocalActor(runtime, actor);
  if (hasNativePlayerAuthority(runtime)) return startNetworkPlayerRest(runtime, actor);
  return startPlayerRest(actor, getLocalPorts(runtime, actor));
}

export function stopLocalPlayerRest(runtime, actor) {
  requireLocalActor(runtime, actor);
  stopNetworkPlayerRest(runtime);
  return stopPlayerRest(actor, getLocalPorts(runtime, actor));
}

export function startCurrentLocalPlayerRest(runtime) {
  return startLocalPlayerRest(runtime, getLocalActor(runtime));
}

export function stopCurrentLocalPlayerRest(runtime) {
  return stopLocalPlayerRest(runtime, getLocalActor(runtime));
}
