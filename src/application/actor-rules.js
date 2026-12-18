import { getLocalActor } from './actor-directory.js';
import { ActorDirectory } from '../core/player-directory.js';
import { isWorldActorPresent } from './world-actor-presence.js';

/**
 * Rules that act on one player, for the extra player bodies of application/world-actors.js.
 * world-actors registers each body's bundle here; hazard and item modules ask for the actor they
 * were handed. The local player always takes the existing local path, so one player behaves
 * exactly as before. Kept free of other application imports so any module can use it.
 *
 * A bundle: { statusType, protect(entity), destroyItem(id, direct), potionScope, itemDomains }.
 */
const bundles = new WeakMap(); // runtime -> WeakMap(actor -> bundle)

export function registerActorRules(runtime, actor, bundle) {
  if (!bundles.has(runtime)) bundles.set(runtime, new WeakMap());
  bundles.get(runtime).set(actor, bundle);
}

export function forgetActorRules(runtime, actor) {
  bundles.get(runtime)?.delete(actor);
}

function bundleFor(runtime, actor) {
  return bundles.get(runtime)?.get(actor) ?? null;
}

/** Another player's body in this world (not the local player). */
export function isWorldActor(runtime, actor) {
  // The bundle lookup comes first: it is a WeakMap read, and the local player never has one.
  return (
    actor != null &&
    bundleFor(runtime, actor) !== null &&
    actor !== getLocalActor(runtime) &&
    runtime.players instanceof ActorDirectory &&
    runtime.players.has(actor.id) &&
    runtime.players.require(actor.id) === actor
  );
}

/** The potion domain of another player's body, or null (the local player's is the local one). */
export function potionScopeFor(runtime, actor) {
  return isWorldActor(runtime, actor) ? (bundleFor(runtime, actor).potionScope ?? null) : null;
}

/** The item domains (inventory, potion, armor, weapon) another player's own items are bound to. */
export function itemDomainsFor(runtime, actor) {
  return isWorldActor(runtime, actor) ? (bundleFor(runtime, actor).itemDomains ?? null) : null;
}

/** The local player, or another player's registered body; anything else is refused. */
export function assertRuleActor(runtime, actor, label) {
  if (actor == null) throw new TypeError(`${label} requires an explicit actor`);
  if (actor !== getLocalActor(runtime) && !isWorldActor(runtime, actor))
    throw new TypeError(`${label} requires this runtime local actor`);
}

/** The status class whose effects (damage, item loss) settle on `actor`. */
export function statusTypeFor(runtime, actor) {
  return isWorldActor(runtime, actor) ? bundleFor(runtime, actor).statusType : runtime.types.状态效果;
}

/** The hazmat check (检查防化服防护) for whoever stands at `entity`. */
export function protectionFor(runtime, actor) {
  if (!isWorldActor(runtime, actor)) return runtime.rules.combat.检查防化服防护;
  const bundle = bundleFor(runtime, actor);
  return (entity) => bundle.protect(entity);
}

/** A ground shrub's scratch (灌木丛) on another player's body: its damage, no log line. */
export function scratchWorldActor(runtime, shrub, actor) {
  runtime.rules.combat.伤害玩家.call(void 0, shrub.自定义数据.get('伤害'), shrub.名称, actor);
  return false;
}

/**
 * Every player body in this world, the local player first unless it is an observer. Only the
 * runtime's own ActorDirectory is read; any other `players` object is not a verified directory.
 */
export function playerBodies(runtime) {
  return runtime.players instanceof ActorDirectory ? runtime.players.list() : [getLocalActor(runtime)];
}

/** Physical actors only; ownership/reward/checkpoint readers use playerBodies instead. */
export function presentPlayerBodies(runtime) {
  return playerBodies(runtime).filter((actor) => isWorldActorPresent(runtime, actor));
}

/** Other player bodies share this world; an observer local does not count as a body. */
export function hasOtherPlayers(runtime) {
  const directory = runtime.players;
  return directory instanceof ActorDirectory && directory.list().length > (directory.localIsObserver ? 0 : 1);
}

/** Observer runtimes may fall back only to a still-registered real body, never their local context. */
function bodyFallback(runtime, fallback) {
  const directory = runtime.players;
  if (!(directory instanceof ActorDirectory) || !directory.localIsObserver) return fallback;
  return fallback != null &&
    fallback !== directory.local &&
    directory.has(fallback.id) &&
    directory.require(fallback.id) === fallback &&
    fallback.attributes?.当前生命值 > 0 &&
    isWorldActorPresent(runtime, fallback)
    ? fallback
    : null;
}

/**
 * The player whose body stands at `target` (a monster's 目标 or an attacked cell); `fallback`
 * when no body does (a pet, a monster, an empty cell), which is what v1535's single player read.
 */
export function bodyAt(runtime, target, fallback) {
  const resolvedFallback = bodyFallback(runtime, fallback);
  if (!target || !hasOtherPlayers(runtime)) return resolvedFallback;
  return (
    playerBodies(runtime).find(
      (body) => body.attributes?.当前生命值 > 0 && isWorldActorPresent(runtime, body) &&
        body.position.x === target.x && body.position.y === target.y,
    ) ??
    resolvedFallback
  );
}

/**
 * The player a monster's hit lands on: the body at its 目标, or the owner of the pet or summon it
 * targets; `fallback` when there is none, and always with one player (what v1535 read).
 */
export function playerHitBy(runtime, monster, fallback) {
  const resolvedFallback = bodyFallback(runtime, fallback);
  if (!hasOtherPlayers(runtime)) return resolvedFallback;
  const target = monster.目标;
  if (!target) return resolvedFallback;
  const bodies = playerBodies(runtime);
  // Match the base attack's physical-body-first policy. An owned pet/summon at the same
  // coordinate does not make its owner the recipient of another body's hit or energy drain.
  return (
    bodies.find(
      (body) =>
        body.attributes?.当前生命值 > 0 && isWorldActorPresent(runtime, body) &&
        body.position.x === target.x && body.position.y === target.y,
    ) ??
    bodies.find(
      (body) => body.attributes?.当前生命值 > 0 && isWorldActorPresent(runtime, body) &&
        (body.activePets.includes(target) || body.summons.includes(target)),
    ) ?? resolvedFallback
  );
}

/** Shared effects use a present standing executor; a sole ordinary local keeps its 0-HP fallback. */
export function nearestStandingBody(runtime, x, y) {
  const local = getLocalActor(runtime);
  const localIsObserver = runtime.players instanceof ActorDirectory && runtime.players.localIsObserver;
  if (!localIsObserver && !hasOtherPlayers(runtime)) return local;
  const localEligible = !localIsObserver && local.attributes?.当前生命值 > 0 && isWorldActorPresent(runtime, local);
  let nearest = localEligible ? local : null;
  let best = localEligible ? Math.abs(local.position.x - x) + Math.abs(local.position.y - y) : Infinity;
  for (const body of playerBodies(runtime)) {
    if (body === local || !(body.attributes?.当前生命值 > 0) || !isWorldActorPresent(runtime, body)) continue;
    const distance = Math.abs(body.position.x - x) + Math.abs(body.position.y - y);
    if (distance < best) {
      best = distance;
      nearest = body;
    }
  }
  return nearest;
}

/**
 * Messages written to the local player ("你踩中了…"): another player's own client shows its own,
 * so on this screen they are dropped rather than misattributed.
 */
export function messageFor(runtime, actor, rule) {
  return isWorldActor(runtime, actor) ? () => undefined : rule;
}
