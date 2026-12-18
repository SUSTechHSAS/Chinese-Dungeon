import { placeItemNearActor } from '../features/world/player-item-placement.js';
import { findNearbyPlacement } from '../world/nearby-placement.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Player item placement requires this runtime local actor');
}

function createPorts(
  runtime,
  actor,
  assertActor = (selectedActor) => requireLocalActor(runtime, selectedActor),
) {
  return {
    assertActor,
    getOrigin(selectedActor) {
      assertActor(selectedActor);
      return { x: selectedActor.position.x, y: selectedActor.position.y };
    },
    getSize(selectedActor) {
      assertActor(selectedActor);
      return runtime.state.world.地牢大小;
    },
    isPositionAvailable(selectedActor, x, y, ...args) {
      assertActor(selectedActor);
      return !runtime.state.world.地牢[y]?.[x]?.关联物品 &&
        runtime.rules.placement.位置是否可用.call(void 0, x, y, ...args);
    },
    addNoPositionLog(selectedActor) {
      assertActor(selectedActor);
      return runtime.rules.notifications.添加日志.call(void 0, '玩家放置物品：没有可放置的位置');
    },
    cloneItem(selectedActor, item) {
      assertActor(selectedActor);
      return runtime.rules.cloning.克隆物品.call(void 0, item);
    },
    placeItem(selectedActor, item, x, y) {
      assertActor(selectedActor);
      return runtime.rules.placement.放置物品到单元格.call(void 0, item, x, y);
    },
  };
}

/** Compose the shared placement workflow only for this runtime's local actor. */
export function placePlayerItemNearActorForRuntime(runtime, actor, item, canBePickedUp = false) {
  requireLocalActor(runtime, actor);
  return placeItemNearActor(actor, item, canBePickedUp, createPorts(runtime, actor));
}

/**
 * Near any player's body: the local player, or another player's body in this world
 * (application/world-actors.js). Only world cells change, so the same placement serves both.
 */
export function placeItemNearBodyForRuntime(runtime, body, item, canBePickedUp = false) {
  if (body === getLocalActor(runtime))
    return placePlayerItemNearActorForRuntime(runtime, body, item, canBePickedUp);
  const assertBody = (selectedActor) => {
    if (selectedActor !== body || !isWorldActor(runtime, selectedActor))
      throw new TypeError('Player item placement requires a registered player body');
  };
  assertBody(body);
  return placeItemNearActor(body, item, canBePickedUp, createPorts(runtime, body, assertBody));
}

/** Place an environmental item around an actual world target, including non-local players.
 * Monsters use this for telegraphed attacks; the observer's placeholder position is irrelevant.
 */
export function placeWorldItemNearPositionForRuntime(runtime, origin, item, canBePickedUp = false) {
  if (!Number.isSafeInteger(origin?.x) || !Number.isSafeInteger(origin?.y)) return null;
  const world = runtime.state.world;
  const target = findNearbyPlacement({
    getOrigin: () => ({ x: origin.x, y: origin.y }),
    getSize: () => world.地牢大小,
    // Unlike a player's own drop, even the center must be clear of players and deployed pets.
    isAvailable: (x, y) => !world.地牢[y]?.[x]?.关联物品 &&
      runtime.rules.placement.位置是否可用.call(void 0, x, y, true),
  });
  if (!target) return { x: null, y: null, 新物品: null };
  const placed = runtime.rules.cloning.克隆物品.call(void 0, item);
  placed.堆叠数量 = 1;
  placed.能否拾起 = canBePickedUp;
  if (!runtime.rules.placement.放置物品到单元格.call(void 0, placed, target.x, target.y))
    return { x: null, y: null, 新物品: null };
  return { x: target.x, y: target.y, 新物品: placed };
}

/** Legacy command boundary; feature callers should pass their actor explicitly. */
export function placeLocalPlayerItemNearRuntime(runtime, item, canBePickedUp = false) {
  return placePlayerItemNearActorForRuntime(runtime, getLocalActor(runtime), item, canBePickedUp);
}
