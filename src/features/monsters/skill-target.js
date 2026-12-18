/**
 * features/monsters/skill-target
 * Which player a monster effect belongs to. Single player: the only registered actor. Several: the
 * owner of the monster's current target, falling back to the nearest body. Rewards and counters
 * follow the same owner, so a second player never receives another player's kill credit.
 */

/** Local adapters inject combat eligibility without changing the source/credit roster below. */
export function canMonsterTargetActor(scope, actor) {
  return typeof scope.ports?.canTargetActor === 'function'
    ? scope.ports.canTargetActor(actor)
    : actor === scope.actor || actor.attributes?.当前生命值 > 0;
}

function ownerOfTarget(scope, target) {
  return scope.actors.find(
    (actor) =>
      canMonsterTargetActor(scope, actor) &&
      (actor.position === target || actor.activePets.includes(target) || actor.summons.includes(target)),
  );
}

function nearestActor(scope, monster) {
  let nearest = null;
  let distance = Infinity;
  for (const actor of scope.actors) {
    if (!canMonsterTargetActor(scope, actor)) continue;
    const 距离 = Math.abs(monster.x - actor.position.x) + Math.abs(monster.y - actor.position.y);
    if (距离 < distance) {
      distance = 距离;
      nearest = actor;
    }
  }
  return nearest;
}

/** The actor, body and pet list an effect belongs to. */
export function resolveMonsterSkillTarget(scope, monster) {
  const owner = monster.目标 ? ownerOfTarget(scope, monster.目标) : null;
  const actor = owner ?? nearestActor(scope, monster);
  return actor ? { actor, position: actor.position, pets: actor.activePets } : null;
}

/** The player whose body a damage source stands on, or null for pets, traps and projectiles. */
export function actorAtBody(scope, source) {
  if (!source) return null;
  return scope.actors.find((actor) => source.x === actor.position.x && source.y === actor.position.y) ?? null;
}

/** Melee sources react only when they stand on a player body; pets and items do not. */
export function standsOnActorBody(scope, source) {
  return actorAtBody(scope, source) !== null;
}

/**
 * Effects that belong to whoever struck the monster. Pets, traps and projectiles return the single
 * registered actor so a single-player kill still credits and drops for that player; the reaction
 * check below only ever matches a real body.
 */
export function resolveMonsterSkillSource(scope, source) {
  const actor = actorAtBody(scope, source) ?? scope.actors[0];
  return actor ? { actor, position: actor.position, pets: actor.activePets } : null;
}
