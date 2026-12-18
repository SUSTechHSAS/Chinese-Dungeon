import { ActorDirectory } from '../core/player-directory.js';
import { getLocalActor } from './actor-directory.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { isWorldActorPresent } from './world-actor-presence.js';

const targetEpochs = new WeakMap();

/** Combat eligibility is not the original roster used by saves, rescue and damage credit. */
export function isMonsterActorTargetable(runtime, actor) {
  if (runtime.disposed || !actor || !(actor.attributes?.当前生命值 > 0)) return false;
  const directory = runtime.players;
  if (directory instanceof ActorDirectory) {
    if (
      !directory.has(actor.id) ||
      directory.require(actor.id) !== actor ||
      (directory.localIsObserver && directory.local === actor)
    )
      return false;
  } else if (actor !== getLocalActor(runtime)) return false;
  return isWorldActorPresent(runtime, actor);
}

/** A pulled living body cannot replace another physical body, including a downed teammate.
 * Keep terrain/pet admission in each original caller; ownership rosters remain untouched. */
export function canMonsterPullActorTo(runtime, actor, x, y) {
  if (!isMonsterActorTargetable(runtime, actor) || !Number.isSafeInteger(x) || !Number.isSafeInteger(y))
    return false;
  const size = runtime.state.world.地牢大小;
  if (x < 0 || y < 0 || x >= size || y >= size) return false;
  const directory = runtime.players;
  return (
    !(directory instanceof ActorDirectory) ||
    !directory
      .list()
      .some(
        (body) =>
          body !== actor &&
          isWorldActorPresent(runtime, body) &&
          body.position.x === x &&
          body.position.y === y,
      )
  );
}

/** Pure target fallback; source/credit resolution keeps using the unfiltered roster. */
export function nearestTargetableMonsterActor(runtime, x, y) {
  const actors =
    runtime.players instanceof ActorDirectory ? runtime.players.list() : [getLocalActor(runtime)];
  let nearest = null,
    best = Infinity;
  for (const actor of actors) {
    if (!isMonsterActorTargetable(runtime, actor)) continue;
    const distance = Math.abs(actor.position.x - x) + Math.abs(actor.position.y - y);
    if (distance < best) {
      best = distance;
      nearest = actor;
    }
  }
  return nearest;
}

function targetEpoch(runtime, actor) {
  return targetEpochs.get(runtime)?.get(actor) ?? 0;
}

function isBodyCoordinate(target, position) {
  if (!target || !position || target.x !== position.x || target.y !== position.y) return false;
  const prototype = Object.getPrototypeOf(target);
  // Minotaur and legacy routes sometimes retain a plain coordinate copy, not the live body.
  // A potion approach coordinate or an actual item/monster is not a player-body target.
  return (
    (prototype === Object.prototype || prototype === null) &&
    !['药水本体X', '药水本体Y', '当前生命值', '自定义数据', '唯一标识', '类型'].some((key) =>
      Object.hasOwn(target, key),
    )
  );
}

/** Called on down, removal or inactivity; registration, HP and item ownership remain untouched. */
export function clearMonsterTargetsForActor(runtime, actor) {
  if (!actor) return 0;
  let epochs = targetEpochs.get(runtime);
  if (!epochs) targetEpochs.set(runtime, (epochs = new WeakMap()));
  epochs.set(actor, targetEpoch(runtime, actor) + 1);
  const position = actor.position,
    ownedTargets = new Set([position, ...(actor.activePets ?? []), ...(actor.summons ?? [])]);
  let cleared = 0;
  for (const monster of runtime.state.world.所有怪物 ?? []) {
    if (!monster) continue;
    if (ownedTargets.has(monster.目标) || isBodyCoordinate(monster.目标, position)) {
      monster.目标 = null;
      monster.目标路径 = null;
      monster.通向目标路径 = null;
      monster.追击玩家中 = false;
      cleared++;
    }
    if (ownedTargets.has(monster.仇恨) || isBodyCoordinate(monster.仇恨, position)) monster.仇恨 = null;
  }
  return cleared;
}

/** A captured attack cannot inherit the same actor's revival/reconnect or a replacement body. */
export function captureMonsterActorTarget(runtime, actor) {
  if (!actor) return () => false;
  const state = runtime.state,
    world = state.world,
    directory = runtime.players,
    floor = world.当前层数,
    floorEpoch = getWorldFloorEpoch(runtime),
    epoch = targetEpoch(runtime, actor),
    position = actor.position,
    attributes = actor.attributes;
  return () =>
    runtime.state === state &&
    state.world === world &&
    runtime.players === directory &&
    world.当前层数 === floor &&
    getWorldFloorEpoch(runtime) === floorEpoch &&
    targetEpoch(runtime, actor) === epoch &&
    actor.position === position &&
    actor.attributes === attributes &&
    isMonsterActorTargetable(runtime, actor);
}

/** Ownership/presence lease for collateral pets after their body is downed by the same strike. */
export function captureMonsterActorPresence(runtime, actor) {
  if (!actor) return () => false;
  const state = runtime.state,
    world = state.world,
    directory = runtime.players,
    floor = world.当前层数,
    floorEpoch = getWorldFloorEpoch(runtime),
    position = actor.position,
    attributes = actor.attributes;
  return () => {
    const registered =
      directory === runtime.players &&
      (directory instanceof ActorDirectory
        ? directory.has(actor.id) && directory.require(actor.id) === actor
        : actor === getLocalActor(runtime));
    return (
      registered &&
      runtime.state === state &&
      state.world === world &&
      world.当前层数 === floor &&
      getWorldFloorEpoch(runtime) === floorEpoch &&
      actor.position === position &&
      actor.attributes === attributes &&
      !(directory instanceof ActorDirectory && directory.localIsObserver && directory.local === actor) &&
      isWorldActorPresent(runtime, actor)
    );
  };
}
