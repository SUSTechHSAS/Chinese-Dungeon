import { runtimeDateNow } from './runtime-clock.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, statusTypeFor } from './actor-rules.js';
import { shouldTickWorldSurvivalSource, shouldTickWorldSurvivalMonster } from './world-survival-stone.js';
import { isMonsterActorTargetable } from './monster-target-lifecycle.js';
import { isWorldActorPetPresent } from './world-actor-presence.js';

const localScopes = new WeakMap();

/** Targeting only needs the roster, the status table, the monster types and the line-of-sight rule. */
function localTargetingScope(runtime) {
  if (!localScopes.has(runtime)) {
    const actor = getLocalActor(runtime);
    localScopes.set(runtime, {
      actor,
      now: () => runtimeDateNow(runtime),
      // A registered directory wins; the local actor is the one-player case.
      get actors() {
        return runtime.players ? runtime.players.list() : [actor];
      },
      // Another player's body (application/world-actors.js) receives the status on itself.
      createPlayerStatusEffectForActor(selectedActor) {
        if (selectedActor !== actor && !isWorldActor(runtime, selectedActor))
          throw new TypeError('Monster skill status requires this runtime local actor');
        const StatusEffect = statusTypeFor(runtime, selectedActor);
        return (type, color, icon, duration, remainingTurns = null, source = null, strength = 1) =>
          new StatusEffect(type, color, icon, duration, remainingTurns, source, selectedActor, strength);
      },
      ports: {
        canTargetActor: (selected) => isMonsterActorTargetable(runtime, selected),
        canTargetPet: (owner, pet) => isWorldActorPetPresent(runtime, owner, pet),
        shouldTickMonster: (monster) => shouldTickWorldSurvivalMonster(runtime, monster),
        shouldTickSource: (source) => shouldTickWorldSurvivalSource(runtime, source),
        world: {
          get 地牢() {
            return runtime.state.world.地牢;
          },
          get 所有怪物() {
            return runtime.state.world.所有怪物;
          },
          get 怪物状态表() {
            return runtime.state.world.怪物状态表;
          },
        },
        data: {
          get 怪物状态() {
            return runtime.data.怪物状态;
          },
        },
        types: {
          get 怪物() {
            return runtime.types.怪物;
          },
          get 宠物() {
            return runtime.types.宠物;
          },
          get 大魔法师() {
            return runtime.types.大魔法师;
          },
        },
        effects: {
          getCheckLineOfSight: () => runtime.rules.pathfinding.检查视线,
          getRandom: () => runtime.state.game.prng,
        },
      },
    });
  }
  return localScopes.get(runtime);
}

export function getLocalMonsterTargetingScope(runtime) {
  return localTargetingScope(runtime);
}
