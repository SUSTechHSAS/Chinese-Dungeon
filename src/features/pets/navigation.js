import { assertPetItemOwner as assertItemOwner } from './execution-check.js';
import { callPetEntity, callPetEffect } from './calls.js';
import { petBehaviorDefaults } from './behavior.js';

/** Navigation animations use the position after landing effects (unlike damage knockback). */
function stepPet(pet, next, { actor, ports: { world, effects } }) {
  const oldX = pet.x,
    oldY = pet.y;
  pet.x = next.x;
  pet.y = next.y;
  callPetEffect(actor, pet, effects.getLanding(actor), [pet, oldX, oldY, pet.x, pet.y]);
  assertItemOwner(actor, pet);
  world.animations.set(pet, {
    旧逻辑X: oldX,
    旧逻辑Y: oldY,
    目标逻辑X: pet.x,
    目标逻辑Y: pet.y,
    视觉X: oldX,
    视觉Y: oldY,
    动画开始时间: callPetEffect(actor, pet, effects.getNow(actor)),
    正在动画: true,
  });
}

function tryPetNeighbor(pet, target, scope) {
  const {
    actor,
    ports: { effects },
  } = scope;
  let best = null;
  let minimum = Math.abs(pet.x - target.x) + Math.abs(pet.y - target.y);
  for (const { dx, dy } of [
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
  ]) {
    const x = pet.x + dx,
      y = pet.y + dy;
    if (
      callPetEffect(actor, pet, effects.getPositionAvailable(actor), [x, y, false, true]) &&
      callPetEffect(actor, pet, effects.getAdjacentMove(actor), [pet.x, pet.y, x, y])
    ) {
      const distance = Math.abs(x - target.x) + Math.abs(y - target.y);
      if (distance < minimum) {
        minimum = distance;
        best = { x, y };
      }
    }
  }
  if (best) stepPet(pet, best, scope);
}

function safePetPath(pet, path, count, scope) {
  const {
    actor,
    ports: { world, effects },
  } = scope;
  let previous = { x: pet.x, y: pet.y };
  if (!Number.isSafeInteger(count) || count < 1 || count >= path.length) return false;
  for (let index = 1; index <= count; index++) {
    const next = path[index];
    const cell = world.dungeon[next?.y]?.[next?.x];
    if (
      !Number.isSafeInteger(next?.x) ||
      !Number.isSafeInteger(next?.y) ||
      !cell ||
      Math.abs(next.x - previous.x) + Math.abs(next.y - previous.y) !== 1 ||
      cell.关联怪物 ||
      (next.x === actor.position.x && next.y === actor.position.y) ||
      actor.activePets.some(
        (other) =>
          other !== pet &&
          other?.是否已放置 &&
          other.层数 === world.floor &&
          other.x === next.x &&
          other.y === next.y,
      ) ||
      (!actor.visitedRooms.has(world.roomMap[next.y][next.x]) && world.roomMap[next.y][next.x] !== -1) ||
      !callPetEffect(actor, pet, effects.getAdjacentMove(actor), [previous.x, previous.y, next.x, next.y]) ||
      !callPetEffect(actor, pet, effects.getPositionAvailable(actor), [next.x, next.y, false, true])
    )
      return false;
    previous = next;
  }
  return true;
}

/** Path selection, fallback and placement remain distinct from monster navigation policies. */
export function movePetTo(pet, target, scope) {
  const {
    actor,
    ports: { world, types, effects, behavior = petBehaviorDefaults },
  } = scope;
  assertItemOwner(actor, pet);
  let path = callPetEffect(actor, pet, effects.getPath(actor), [
    pet.x,
    pet.y,
    target.x,
    target.y,
    behavior.pathBudget,
    true,
  ]);
  const teleport = Object.values(pet.自定义数据.get('装备') || {}).find((item) => {
    assertItemOwner(actor, item);
    const matches = item instanceof types.teleport;
    assertItemOwner(actor, pet);
    assertItemOwner(actor, item);
    return matches;
  });
  if (!path || path.length <= 1 || path.length > behavior.maximumPathLength) {
    if (teleport && actor.position.x == target.x && actor.position.y == target.y) {
      callPetEntity(actor, pet, pet, effects.getTeleport(actor, pet), []);
      return;
    }
    path = callPetEffect(actor, pet, effects.getPath(actor), [
      pet.x,
      pet.y,
      target.x,
      target.y,
      behavior.pathBudget,
      true,
      true,
      true,
    ]);
    if (!path) {
      tryPetNeighbor(pet, target, scope);
      // The old code dereferenced null.length after a completed fallback move.
      return;
    }
  }
  const distance = effects.getMovementDistance(actor, pet);
  let steps = Math.min(distance, path.length - 1);
  assertItemOwner(actor, pet);
  let next = path[steps];
  if (typeof effects.getDetourPath === 'function' && !safePetPath(pet, path, steps, scope)) {
    const detour = callPetEffect(actor, pet, effects.getDetourPath(actor, pet), [
      pet.x,
      pet.y,
      target.x,
      target.y,
      behavior.pathBudget,
    ]);
    if (!Array.isArray(detour)) return;
    steps = Math.min(distance, detour.length - 1);
    if (!safePetPath(pet, detour, steps, scope)) {
      if (!next && teleport) callPetEntity(actor, pet, pet, effects.getTeleport(actor, pet), []);
      return;
    }
    next = detour[steps];
  }
  if (next) {
    const cell = world.dungeon[next.y]?.[next.x];
    if (
      cell &&
      !cell.关联怪物 &&
      !(next.x === actor.position.x && next.y === actor.position.y) &&
      callPetEffect(actor, pet, effects.getPositionAvailable(actor), [next.x, next.y, false, true]) &&
      (actor.visitedRooms.has(world.roomMap[next.y][next.x]) || world.roomMap[next.y][next.x] == -1)
    ) {
      stepPet(pet, next, scope);
    }
  } else if (teleport) callPetEntity(actor, pet, pet, effects.getTeleport(actor, pet), []);
}

export function teleportPetToOwner(pet, { actor, ports: { world, effects } }) {
  assertItemOwner(actor, pet);
  const destination = callPetEffect(actor, pet, effects.getFindPlacement(actor), [
    actor.position.x,
    actor.position.y,
  ]);
  if (destination) {
    const oldX = pet.x,
      oldY = pet.y;
    pet.x = destination.x;
    pet.y = destination.y;
    callPetEffect(actor, pet, effects.getLanding(actor), [pet, oldX, oldY, pet.x, pet.y]);
    assertItemOwner(actor, pet);
    pet.层数 = world.floor;
    callPetEffect(actor, pet, effects.getRender(actor));
  }
}
