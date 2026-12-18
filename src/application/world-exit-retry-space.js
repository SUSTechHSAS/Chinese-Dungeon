import { buildLocalFloorModel } from './floor-model.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { presentWorldActors } from './world-actor-presence.js';

const snapshots = new WeakMap();
const disposers = new WeakSet();
const modelFields = ['blocked', 'walls', 'item', 'oneWay'];
const equal = (left, right) =>
  left.length === right.length && left.every((value, index) => value === right[index]);
const failure = () =>
  Object.assign(new TypeError('Native exit retry requires a complete current floor'), {
    code: 'WORLD_EXIT_RETRY_SPACE_INVALID',
  });

/** Exact placement-relevant state, not a hash or a game revision. Only callers with pending
 * exits use this at a real FIFO mutation boundary; ACK, chat and snapshot paths never call it.
 * One current-floor cache retains compact byte arrays, not old floor/transcript histories. */
export function captureWorldExitRetrySpace(runtime) {
  const world = runtime.state.world,
    size = world.地牢大小,
    dungeon = world.地牢;
  if (
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > 512 ||
    !Array.isArray(dungeon) ||
    dungeon.length !== size ||
    !dungeon.every((row) => Array.isArray(row) && row.length === size)
  )
    throw failure();
  const model = buildLocalFloorModel(runtime),
    flags = new Uint8Array(size * size),
    cellTypes = runtime.data.单元格类型;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const cell = dungeon[y][x];
      if (!cell) throw failure();
      flags[y * size + x] =
        ([cellTypes.房间, cellTypes.走廊, cellTypes.门].includes(cell.背景类型) ? 1 : 0) |
        (cell.关联物品 ? 2 : 0) |
        (cell.关联怪物 ? 4 : 0) |
        (cell.环境 === runtime.data.环境类型.岩浆 ? 8 : 0);
    }
  const bodies = [];
  for (const body of presentWorldActors(runtime)) {
    bodies.push(body.id, body.position.x, body.position.y, body.attributes.当前生命值 > 0);
    for (const pet of body.activePets ?? []) bodies.push(pet, pet.x, pet.y, pet.层数);
  }
  const roots = [
    runtime.state,
    world,
    runtime.state.game,
    runtime.nativeHost,
    runtime.players,
    runtime.types,
    runtime.data,
    runtime.platform,
    dungeon,
    world.房间列表,
    world.房间地图,
    getWorldFloorEpoch(runtime),
    world.当前层数,
    world.红蓝开关状态,
    world.绿紫开关状态,
    runtime.rules.placement.位置是否可用,
  ];
  const previous = snapshots.get(runtime);
  if (
    previous &&
    equal(previous.roots, roots) &&
    equal(previous.bodies, bodies) &&
    equal(previous.flags, flags) &&
    modelFields.every((key) => equal(previous.model[key], model[key]))
  )
    return previous.token;
  const token = Object.freeze({});
  snapshots.set(runtime, { roots, bodies, flags, model, token });
  if (!disposers.has(runtime)) {
    disposers.add(runtime);
    runtime.onDispose(() => {
      snapshots.delete(runtime);
      disposers.delete(runtime);
    });
  }
  return token;
}

export function clearWorldExitRetrySpace(runtime) {
  return snapshots.delete(runtime);
}
