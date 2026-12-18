import { triggerRockfallTrap } from '../features/world/rockfall-trap.js';
import { getLocalActorScope } from './actor-directory.js';
import { assertRuleActor } from './actor-rules.js';

function assertLocalActor(runtime, actor) {
  // The local player, or another player's body (application/world-actors.js).
  assertRuleActor(runtime, actor, 'Rockfall trap');
}

function createCapabilities(runtime) {
  return {
    getActors(actor) {
      assertLocalActor(runtime, actor);
      return getLocalActorScope(runtime).actors;
    },
    assertVictim(actor, victim) {
      assertLocalActor(runtime, actor);
      if (victim !== actor) throw new TypeError('Rockfall trap cannot affect a foreign actor');
    },
    getDamageRule(actor) {
      assertLocalActor(runtime, actor);
      return runtime.rules.combat.伤害玩家;
    },
  };
}

export function triggerRockfallTrapForRuntime(runtime, actor, trap) {
  assertLocalActor(runtime, actor);
  return triggerRockfallTrap(actor, trap, createCapabilities(runtime));
}
