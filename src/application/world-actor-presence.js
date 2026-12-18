import { canStep, ITEM } from '../core/floor-model.js';
import { buildLocalFloorModel } from './floor-model.js';
import { getLocalActor } from './actor-directory.js';

/** Transport absence is not death or identity removal. Retained actors remain serializable,
 * but do not occupy a cell, fight, or keep connected teammates waiting at an exit. */
const absentActors = new WeakMap();

export function isWorldActorPresent(runtime, actor) {
  if (!actor || absentActors.get(runtime)?.has(actor)) return false;
  return runtime.nativeHost?.protocol?.isActorSuspended?.(actor.id) !== true;
}

export function suspendWorldActorPresence(runtime, actor) {
  if (!actor) return false;
  let absent = absentActors.get(runtime);
  if (!absent) absentActors.set(runtime, (absent = new WeakSet()));
  if (absent.has(actor)) return false;
  absent.add(actor);
  return true;
}

export function restoreWorldActorPresence(runtime, actor) {
  return actor ? (absentActors.get(runtime)?.delete(actor) ?? false) : false;
}

/** Use only for physical gameplay. Inventory ownership and checkpoint cohorts keep raw list(). */
export function presentWorldActors(runtime) {
  return (runtime.players?.list() ?? []).filter((actor) => isWorldActorPresent(runtime, actor));
}

/** Physical pet presence is separate from its retained owner/item record. Dormant deployed pets
 * still occupy their real cell; recalled, away and other-floor pets do not. */
export function isWorldActorPetPresent(runtime, owner, pet) {
  const size = runtime.state.world.地牢大小;
  return Boolean(
    owner &&
      !(runtime.players?.localIsObserver === true && runtime.players.local === owner) &&
      isWorldActorPresent(runtime, owner) &&
      owner.activePets?.includes(pet) &&
      pet?.是否已放置 === true &&
      pet.层数 === runtime.state.world.当前层数 &&
      Number.isSafeInteger(pet.x) &&
      Number.isSafeInteger(pet.y) &&
      pet.x >= 0 &&
      pet.y >= 0 &&
      pet.x < size &&
      pet.y < size,
  );
}

/** A physical pet owned by the runtime-local player or one registered teammate.
 * Observer placeholders never acquire physical pets; retained downed teammate pets still do. */
export function isPlayerOwnedPetPresent(runtime, owner, pet) {
  if (owner !== getLocalActor(runtime)) return isWorldActorPetPresent(runtime, owner, pet);
  const size = runtime.state.world.地牢大小;
  return Boolean(
    runtime.players?.localIsObserver !== true &&
      isWorldActorPresent(runtime, owner) &&
      owner.activePets?.includes(pet) &&
      pet?.是否已放置 === true &&
      pet.层数 === runtime.state.world.当前层数 &&
      Number.isSafeInteger(pet.x) &&
      Number.isSafeInteger(pet.y) &&
      pet.x >= 0 &&
      pet.y >= 0 &&
      pet.x < size &&
      pet.y < size,
  );
}

/** The old cell may have been occupied while away. Re-enter without moving any other player,
 * advancing the game RNG, or treating a retained identity as a new character. */
export function findWorldActorReentryPosition(
  runtime,
  actor,
  { partyWalkThrough = false, sharedHead = null, dialogueSource = null } = {},
) {
  const world = runtime.state.world,
    size = world.地牢大小,
    inside = (point) =>
      Number.isSafeInteger(point?.x) &&
      Number.isSafeInteger(point?.y) &&
      point.x >= 0 &&
      point.y >= 0 &&
      point.x < size &&
      point.y < size;
  if (
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > 512 ||
    !runtime.players?.has(actor?.id) ||
    runtime.players.require(actor.id) !== actor
  )
    return null;
  const model = buildLocalFloorModel(runtime),
    switches = { redBlue: world.红蓝开关状态, greenPurple: world.绿紫开关状态 },
    lava = runtime.data.环境类型?.岩浆,
    occupied = new Set(),
    cellTypes = runtime.data.单元格类型;
  for (const body of presentWorldActors(runtime)) {
    if (!partyWalkThrough && body !== actor && inside(body.position))
      occupied.add(body.position.y * size + body.position.x);
    for (const pet of body.activePets ?? [])
      if (isWorldActorPetPresent(runtime, body, pet)) occupied.add(pet.y * size + pet.x);
  }
  const terrainAvailable = (x, y) => {
    const cell = world.地牢[y]?.[x],
      index = y * size + x,
      item = model.item[index];
    // canStep's zero-length line intentionally ignores background walls/locked doors. It is
    // movement geometry, not destination admission; prove the actual background separately.
    return Boolean(
      cell &&
        !model.blocked[index] &&
        [cellTypes.房间, cellTypes.走廊, cellTypes.门].includes(cell.背景类型) &&
        (!cell.关联物品?.阻碍怪物 ||
          (x === actor.position.x && y === actor.position.y && cell.关联物品 === dialogueSource)) &&
        (lava === undefined || cell.环境 !== lava) &&
        item !== ITEM.BLOCKS &&
        !(item === ITEM.RED && switches.redBlue === '红') &&
        !(item === ITEM.BLUE && switches.redBlue === '蓝') &&
        !(item === ITEM.GREEN && switches.greenPurple === '绿') &&
        !(item === ITEM.PURPLE && switches.greenPurple === '紫'),
    );
  };
  const available = (x, y) => {
    if (!terrainAvailable(x, y) || occupied.has(y * size + x)) return false;
    const monster = world.地牢[y][x].关联怪物;
    return !monster || (x === actor.position.x && y === actor.position.y && monster === sharedHead);
  };
  const anchors = [actor.position, actor.spawnPosition].filter(inside);
  for (const anchor of anchors) {
    if (!terrainAvailable(anchor.x, anchor.y)) continue;
    const seen = new Uint8Array(size * size),
      queue = new Uint32Array(size * size);
    let length = 1;
    queue[0] = anchor.y * size + anchor.x;
    seen[queue[0]] = 1;
    for (let head = 0; head < length; head++) {
      const index = queue[head],
        x = index % size,
        y = Math.floor(index / size);
      if (available(x, y)) return { x, y };
      for (const [dx, dy] of [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ]) {
        const nx = x + dx,
          ny = y + dy,
          next = ny * size + nx;
        if (
          nx < 0 ||
          ny < 0 ||
          nx >= size ||
          ny >= size ||
          seen[next] ||
          !canStep(model, switches, x, y, nx, ny)
        )
          continue;
        seen[next] = 1;
        queue[length++] = next;
      }
    }
  }
  // Both recorded anchors can become terrain while the body is away. A bounded current-floor
  // recovery chooses a real legal cell, never a guessed coordinate, a random draw or a turn.
  if (!anchors.some((anchor) => terrainAvailable(anchor.x, anchor.y))) {
    const origin = inside(actor.spawnPosition) ? actor.spawnPosition : anchors[0];
    let best = null,
      distance = Infinity;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        if (!available(x, y)) continue;
        const nextDistance = origin ? Math.abs(x - origin.x) + Math.abs(y - origin.y) : 0;
        if (nextDistance < distance) {
          best = { x, y };
          distance = nextDistance;
        }
      }
    return best;
  }
  return null;
}
