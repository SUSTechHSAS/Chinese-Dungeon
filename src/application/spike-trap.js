import { triggerSpikeTrap } from '../features/world/spike-trap.js';

import { assertRuleActor, isWorldActor, statusTypeFor } from './actor-rules.js';
import { captureMonsterActorTarget } from './monster-target-lifecycle.js';
import { isWorldEnvironmentTarget, worldEnvironmentContactActors } from './world-environment-targets.js';

function assertLocalActor(runtime, actor) {
  // The local player, or another player's body (application/world-actors.js).
  assertRuleActor(runtime, actor, 'Spike trap');
}

function createCapabilities(runtime) {
  return {
    getActors(actor) {
      assertLocalActor(runtime, actor);
      return worldEnvironmentContactActors(runtime, actor);
    },
    assertVictim(actor, victim) {
      assertLocalActor(runtime, actor);
      if (victim !== actor) throw new TypeError('Spike trap cannot affect a foreign actor');
    },
    getDamageRule(actor) {
      assertLocalActor(runtime, actor);
      return runtime.rules.combat.伤害玩家;
    },
    captureActor(actor) {
      assertLocalActor(runtime, actor);
      return isWorldActor(runtime, actor) ? captureMonsterActorTarget(runtime, actor) : () => true;
    },
    getStatusEffectType(actor) {
      assertLocalActor(runtime, actor);
      return statusTypeFor(runtime, actor);
    },
    getStatusEffectColor(actor, name) {
      assertLocalActor(runtime, actor);
      return runtime.data.效果颜色编号映射[runtime.data.效果名称编号映射[name]];
    },
  };
}

export function triggerSpikeTrapForRuntime(runtime, actor, trap) {
  assertLocalActor(runtime, actor);
  if (!isWorldEnvironmentTarget(runtime, actor)) return false;
  return triggerSpikeTrap(actor, trap, createCapabilities(runtime));
}
