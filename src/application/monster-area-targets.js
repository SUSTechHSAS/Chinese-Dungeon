import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import {
  isMonsterActorTargetable,
  captureMonsterActorTarget,
  captureMonsterActorPresence,
} from './monster-target-lifecycle.js';
import { isWorldActorPresent, isWorldActorPetPresent } from './world-actor-presence.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { resolvePetCombatContext } from './pet-combat.js';

export function listMonsterAreaTargets(runtime) {
  return getLocalMonsterTargetingScope(runtime)
    .actors.filter(
      (actor) =>
        isWorldActorPresent(runtime, actor) &&
        !(runtime.players?.localIsObserver === true && runtime.players.local === actor),
    )
    .map((actor) => ({ actor, position: actor.position, pets: actor.activePets }));
}

/** Ownership/domain identity is independent of a pet's coordinates or another owner's body. */
export function captureMonsterAreaPet(runtime, owner, pet) {
  const current = captureMonsterActorPresence(runtime, owner);
  const combat = pet ? resolvePetCombatContext(pet, runtime) : null;
  return () =>
    current() &&
    isWorldActorPetPresent(runtime, owner, pet) &&
    // resolveItemDomain returns a fresh wrapper; its actor and ports carry the binding identity.
    combat.actor === owner &&
    resolvePetCombatContext(pet, runtime).actor === owner &&
    resolvePetCombatContext(pet, runtime).ports === combat.ports;
}

/** Instant archmage patterns retain the real caster/floor, not a player's damage epoch. */
export function captureMonsterAreaSource(runtime, monster) {
  const state = runtime.state,
    world = state.world,
    dungeon = world.地牢,
    floor = world.当前层数,
    epoch = getWorldFloorEpoch(runtime),
    directory = runtime.players,
    host = runtime.nativeHost,
    Type = Object.getPrototypeOf(monster);
  return () =>
    !runtime.disposed &&
    runtime.state === state &&
    state.world === world &&
    runtime.players === directory &&
    runtime.nativeHost === host &&
    host?.closed !== true &&
    world.地牢 === dungeon &&
    world.当前层数 === floor &&
    getWorldFloorEpoch(runtime) === epoch &&
    Object.getPrototypeOf(monster) === Type &&
    monster.当前生命值 > 0 &&
    world.所有怪物.includes(monster) &&
    dungeon[monster.y]?.[monster.x]?.关联怪物 === monster;
}
