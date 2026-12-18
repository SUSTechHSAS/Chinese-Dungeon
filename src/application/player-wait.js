import { waitForPlayer } from '../features/player/wait.js';
import { getLocalActor } from './actor-directory.js';
import { hasNativePlayerAuthority, isNativePlayerInputBlocked } from './network-player-lifecycle.js';
import { REST_INTENT_CAPABILITY } from '../features/network/rest-intent.js';

const portsByRuntime = new WeakMap();

function requireLocalActor(runtime, actor) {
  const local = getLocalActor(runtime);
  if (actor == null) throw new TypeError('Player wait requires an explicit actor');
  if (actor !== local) throw new TypeError('Player wait only has the existing local-player capability');
  return actor;
}

function createPorts(runtime) {
  function assertLocal(actor) {
    if (actor !== getLocalActor(runtime))
      throw new TypeError('Player wait capability received a foreign actor');
  }

  return {
    isDeathScreenVisible(actor) {
      assertLocal(actor);
      return runtime.state.ui.死亡界面已显示;
    },
    stopRest(actor) {
      assertLocal(actor);
      return runtime.rules.rest.停止休息.call(void 0);
    },
    processTurn(actor) {
      assertLocal(actor);
      return runtime.rules.turns.处理回合逻辑.call(void 0);
    },
    updateCamera(actor) {
      assertLocal(actor);
      return runtime.rules.camera.更新视口.call(void 0);
    },
  };
}

export function waitForPlayerWithRuntime(runtime, fromRest = false, actor = undefined) {
  const selectedActor = requireLocalActor(runtime, actor === undefined ? getLocalActor(runtime) : actor);
  if (hasNativePlayerAuthority(runtime)) {
    if (
      (fromRest && !selectedActor.isResting) ||
      isNativePlayerInputBlocked(runtime) ||
      !(selectedActor.attributes.当前生命值 > 0) ||
      !(selectedActor.attributes.允许移动 <= 0)
    )
      return false;
    // Rest is only a paced stream of intents. The server alone advances resources and AI.
    return (
      runtime.session.send('playerAction', {
        type: 'wait',
        ...(fromRest && runtime.session.hasCapability?.(REST_INTENT_CAPABILITY) ? { rest: true } : {}),
      }) !== false
    );
  }
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return waitForPlayer(selectedActor, fromRest, portsByRuntime.get(runtime));
}
