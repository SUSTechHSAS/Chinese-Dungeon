import { triggerBlindnessTrap } from '../features/world/blindness-trap.js';

import { assertRuleActor, messageFor, protectionFor, statusTypeFor } from './actor-rules.js';
import { isWorldEnvironmentTarget, worldEnvironmentContactActors } from './world-environment-targets.js';

function assertLocalActor(runtime, actor) {
  // The local player, or another player's body (application/world-actors.js).
  assertRuleActor(runtime, actor, 'Blindness trap');
}

function createCapabilities(runtime) {
  return {
    getActors(actor) {
      assertLocalActor(runtime, actor);
      return worldEnvironmentContactActors(runtime, actor);
    },
    assertVictim(actor, victim) {
      assertLocalActor(runtime, actor);
      if (victim !== actor) throw new TypeError('Blindness trap cannot affect a foreign actor');
    },
    isProtected(actor, victim) {
      assertLocalActor(runtime, actor);
      if (victim !== actor) throw new TypeError('Blindness trap cannot protect a foreign actor');
      return protectionFor(runtime, victim).call(void 0, victim.position, victim);
    },
    getStatusEffectType(actor) {
      assertLocalActor(runtime, actor);
      return statusTypeFor(runtime, actor);
    },
    notify(actor, message, type) {
      assertLocalActor(runtime, actor);
      return messageFor(runtime, actor, runtime.rules.notifications.显示通知).call(void 0, message, type);
    },
  };
}

export function triggerBlindnessTrapForRuntime(runtime, actor, trap) {
  assertLocalActor(runtime, actor);
  if (!isWorldEnvironmentTarget(runtime, actor)) return false;
  return triggerBlindnessTrap(actor, trap, createCapabilities(runtime));
}
