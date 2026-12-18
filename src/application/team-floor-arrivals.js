import { ITEM, canStep } from '../core/floor-model.js';
import { isWorldActor } from './actor-rules.js';
import { buildLocalFloorModel } from './floor-model.js';

const directions = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

/** Plan a whole native team before committing any body positions or floor events. */
export function planTeamFloorArrival(
  runtime,
  actors,
  origin,
  preferredPositions = new Map(),
  { cachedFloor = null, anchorActor = null } = {},
) {
  if (
    !runtime ||
    runtime.disposed ||
    !Array.isArray(actors) ||
    actors.length > 256 ||
    !(preferredPositions instanceof Map)
  )
    return null;
  const selected = new Array(actors.length);
  for (let index = 0; index < selected.length; index++) {
    const actor = actors[index];
    if (!isWorldActor(runtime, actor)) return null;
    selected[index] = actor;
  }
  const directory = runtime.players,
    world = runtime.state?.world,
    types = runtime.types,
    cellTypes = runtime.data?.单元格类型;
  const currentFloor = world?.当前层数,
    layers = world?.所有地牢层,
    cached = cachedFloor === null || !(layers instanceof Map) ? null : layers.get(cachedFloor),
    activeDungeon = world?.地牢,
    dungeon = cachedFloor === null ? activeDungeon : cached?.地牢数组,
    size = cachedFloor === null ? world?.地牢大小 : dungeon?.length,
    Cell = types?.单元格,
    x = origin?.x,
    y = origin?.y;
  if (
    new Set(selected).size !== selected.length ||
    (cachedFloor !== null && (!Number.isSafeInteger(cachedFloor) || !cached || !(layers instanceof Map))) ||
    (anchorActor !== null && !selected.includes(anchorActor)) ||
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > 512 ||
    !Array.isArray(dungeon) ||
    dungeon.length !== size ||
    typeof Cell !== 'function' ||
    !Cell.prototype ||
    !cellTypes ||
    cellTypes.楼梯下楼 == null ||
    cellTypes.楼梯上楼 == null ||
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    x < 0 ||
    y < 0 ||
    x >= size ||
    y >= size
  )
    return null;
  for (let row = 0; row < size; row++) {
    if (!Array.isArray(dungeon[row]) || dungeon[row].length !== size) return null;
    for (let column = 0; column < size; column++) if (!(dungeon[row][column] instanceof Cell)) return null;
  }
  if (selected.length === 0) return new Map();

  const floor = currentFloor,
    lava = runtime.data.环境类型?.岩浆,
    switches = { redBlue: world.红蓝开关状态, greenPurple: world.绿紫开关状态 },
    stairs = new Set([cellTypes.楼梯下楼, cellTypes.楼梯上楼]),
    model = buildLocalFloorModel(runtime, cachedFloor === null ? world : { ...world, 地牢: dungeon, 地牢大小: size });
  const current = () =>
    !runtime.disposed &&
    runtime.players === directory &&
    runtime.state.world === world &&
    runtime.types === types &&
    world.地牢 === activeDungeon &&
    (cachedFloor === null
      ? world.地牢大小 === size
      : world.所有地牢层 === layers && layers.get(cachedFloor) === cached && cached.地牢数组 === dungeon) &&
    world.当前层数 === floor &&
    world.红蓝开关状态 === switches.redBlue &&
    world.绿紫开关状态 === switches.greenPurple &&
    selected.every((actor) => isWorldActor(runtime, actor));
  if (!current()) return null;
  const cells = size * size,
    seen = new Uint8Array(cells),
    queue = new Uint32Array(cells);
  queue[0] = y * size + x;
  seen[queue[0]] = 1;
  let length = 1;
  // Reachability follows the same four-way native geometry as freeSpawn, not the observer's gear.
  for (let head = 0; head < length; head++) {
    const index = queue[head],
      fromX = index % size,
      fromY = Math.floor(index / size);
    for (const [dx, dy] of directions) {
      const toX = fromX + dx,
        toY = fromY + dy;
      if (toX < 0 || toY < 0 || toX >= size || toY >= size) continue;
      const next = toY * size + toX;
      if (seen[next] || !canStep(model, switches, fromX, fromY, toX, toY)) continue;
      seen[next] = 1;
      queue[length++] = next;
    }
  }
  const originIndex = y * size + x;
  const available = (index, actor = null) => {
    const cellX = index % size,
      cellY = Math.floor(index / size),
      cell = dungeon[cellY][cellX];
    return (
      !model.blocked[index] &&
      !cell.关联怪物 &&
      (lava === undefined || cell.环境 !== lava) &&
      (model.item[index] === ITEM.NONE ||
        (model.item[index] === ITEM.OTHER && (stairs.has(cell.类型) || (anchorActor !== null && actor === anchorActor && index === originIndex)))) &&
      canStep(model, switches, cellX, cellY, cellX, cellY)
    );
  };
  const planned = new Map(),
    reserved = new Set();
  const reserve = (actor, index) => {
    reserved.add(index);
    planned.set(actor, { x: index % size, y: Math.floor(index / size) });
  };
  // Teleport has an exact owner-selected anchor, not a best-effort return preference. This
  // also preflights a real cached floor before departure, so a full room cannot strand a team.
  if (anchorActor !== null) {
    if (!available(originIndex, anchorActor)) return null;
    reserve(anchorActor, originIndex);
  }
  // Reserve every usable preference first so a nearer fallback cannot take another body's return cell.
  for (const actor of selected) {
    if (planned.has(actor)) continue;
    const preferred = preferredPositions.get(actor),
      preferredX = preferred?.x,
      preferredY = preferred?.y;
    if (
      !Number.isInteger(preferredX) ||
      !Number.isInteger(preferredY) ||
      preferredX < 0 ||
      preferredY < 0 ||
      preferredX >= size ||
      preferredY >= size
    )
      continue;
    const index = preferredY * size + preferredX;
    if (seen[index] && !reserved.has(index) && available(index)) reserve(actor, index);
  }
  let head = 0;
  for (const actor of selected) {
    if (planned.has(actor)) continue;
    while (head < length) {
      const index = queue[head++];
      if (reserved.has(index) || !available(index)) continue;
      reserve(actor, index);
      break;
    }
    if (!planned.has(actor)) return null;
  }
  return current() ? planned : null;
}
