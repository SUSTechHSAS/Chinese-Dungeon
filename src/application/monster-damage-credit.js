import { isWorldActor } from './actor-rules.js';

// Credit accompanies one synchronous native damage call; source strings and subclass dispatch
// remain intact. Nothing is put on shared monsters, mutable wire fields or the local player.
const credits = new WeakMap();

function targetsFor(runtime, target) {
  const Part = runtime.types.巨人部位;
  return typeof Part === 'function' && target instanceof Part && target.主体
    ? [target, target.主体]
    : [target];
}

export function invokeWorldActorMonsterDamage(runtime, actor, target, method, args, check) {
  check?.();
  if (!isWorldActor(runtime, actor)) throw new TypeError('Monster damage credit requires a registered actor');
  return invokeCreditedMonsterDamage(runtime, actor, target, method, args, check);
}

/** Local casts need the same callback guard without pretending to be a remote damage owner. */
export function invokeGuardedMonsterDamage(runtime, target, method, args, check) {
  check();
  return invokeCreditedMonsterDamage(runtime, null, target, method, args, check);
}

function invokeCreditedMonsterDamage(runtime, actor, target, method, args, check) {
  let records = credits.get(runtime);
  if (!records) credits.set(runtime, (records = new WeakMap()));
  const targets = targetsFor(runtime, target);
  const previous = targets.map((entity) => records.get(entity));
  const credit = { actor, source: args[1], dungeon: runtime.state.world.地牢, check };
  for (const entity of targets) records.set(entity, credit);
  try {
    return Reflect.apply(method, target, args);
  } finally {
    targets.forEach((entity, index) => {
      if (previous[index]) records.set(entity, previous[index]);
      else records.delete(entity);
    });
  }
}

/** An optional operation guard also reaches a native base call made by a monster subclass.
 * Keep it even if the world was just replaced: stale ingress must abort, not become a local hit.
 */
export function getWorldActorMonsterDamageCheck(runtime, target, source) {
  const credit = credits.get(runtime)?.get(target);
  return credit && credit.source === source ? credit.check : undefined;
}

/** Called at native monster-damage ingress, before callbacks can move or remove the caster. */
export function getWorldActorMonsterDamageCredit(runtime, target, source) {
  const credit = credits.get(runtime)?.get(target);
  return credit &&
    credit.source === source &&
    runtime.state.world.地牢 === credit.dungeon &&
    isWorldActor(runtime, credit.actor)
    ? credit.actor
    : null;
}
