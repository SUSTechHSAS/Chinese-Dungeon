import {
  getNetworkWorldGroundLocations,
  invalidateNetworkWorldIndex,
} from '../features/network/state-world.js';

/** A presentation alias is not ownership or executable NPC authority. Only a
 * previously validated native inventory/one-ground-cell alias may be reconciled.
 */
const own = (value, key) => Object.getOwnPropertyDescriptor(value, key)?.value;
const nativeNpc = (Type, item) =>
  typeof Type === 'function' && Object.getPrototypeOf(item) === Type.prototype;
const identity = (item) => String(own(item, '唯一标识'));

function groundLocations(world, items, worldIndex = null) {
  const indexed = getNetworkWorldGroundLocations(worldIndex, world, items);
  if (indexed) return indexed;
  const locations = new Map();
  for (let y = 0; y < world.地牢.length; y++)
    for (let x = 0; x < world.地牢[y].length; x++) {
      const cell = world.地牢[y][x],
        item = cell.关联物品;
      if (!item) continue;
      const id = identity(item);
      if (!items.has(id)) continue;
      const previous = locations.get(id);
      if (previous) previous.count++;
      else locations.set(id, { item, cell, x, y, count: 1 });
    }
  return locations;
}

function exactLocation(item, location) {
  return (
    location?.count === 1 &&
    location.item === item &&
    own(item, 'x') === location.x &&
    own(item, 'y') === location.y
  );
}

/** Reuse an unchanged private NPC only for direct references at its proven old
 * cell. Reject new nested stock/drop/timer aliases before any construction.
 */
export function retainNetworkPrivateWorldLinks(
  codec,
  self,
  graph,
  worldItems,
  world,
  patch,
  worldIndex = null,
) {
  const Type = codec.ports.types.自定义NPC;
  if (typeof Type !== 'function') return;
  const candidates = [...graph.items].filter(
    ([id, item]) =>
      nativeNpc(Type, item) &&
      worldItems.get(id) === item &&
      graph.inventory.get(own(item, '唯一标识')) === item,
  );
  if (!candidates.length) return;
  const locations = groundLocations(world, graph.items, worldIndex),
    timers = new Set(world.所有计时器),
    retained = new Map();
  const records = new Map(self.items.map((record) => [record.唯一标识符串, record]));
  for (const [id, item] of candidates) {
    const location = locations.get(id);
    if (!exactLocation(item, location) || timers.has(item)) continue;
    codec.retainKnownItem(records.get(id), item);
    retained.set(id, location);
  }
  if (!retained.size) return;
  const directItems = new Set(),
    directCells = new Set();
  for (const entry of patch.脏单元格) {
    const itemId = entry.物品?.唯一标识符串;
    const cellId = entry.单元格?.关联物品标识;
    for (const id of [itemId, cellId]) {
      if (!retained.has(id)) continue;
      const location = retained.get(id);
      if (entry.x !== location.x || entry.y !== location.y)
        throw new TypeError('An unchanged carried NPC cannot move in a world-only update');
    }
    if (retained.has(itemId)) directItems.add(entry.物品);
    if (retained.has(cellId)) directCells.add(entry.单元格);
  }
  const stack = [patch];
  while (stack.length) {
    const value = stack.pop();
    if (!value || typeof value !== 'object') continue;
    if (retained.has(value.唯一标识符串) && !directItems.has(value))
      throw new TypeError('A retained carried NPC cannot enter world stock, drops or timers');
    if (retained.has(value.关联物品标识) && !directCells.has(value))
      throw new TypeError('A retained carried NPC has an unknown world reference');
    stack.push(...Object.values(value));
  }
}

/** Private-only updates mint a new native graph. Repoint only its proven old
 * cell through detached row/cell copy-on-write, never through a published write.
 */
export function relinkNetworkPrivateWorldLinks(
  Type,
  graph,
  worldItems,
  previous,
  world,
  baseWorld,
  worldIndex = null,
) {
  if (!previous || typeof Type !== 'function') return { world, changed: false };
  const replacements = [];
  for (const [id, item] of graph.items) {
    const old = previous.graph.items.get(id);
    if (
      item === old ||
      !nativeNpc(Type, item) ||
      !old ||
      !nativeNpc(Type, old) ||
      previous.worldItems.get(id) !== old ||
      worldItems.get(id) !== old ||
      graph.inventory.get(own(item, '唯一标识')) !== item ||
      previous.graph.inventory.get(own(old, '唯一标识')) !== old
    )
      continue;
    replacements.push({ id, item, old });
  }
  if (!replacements.length) return { world, changed: false };
  const previousLocations = groundLocations(baseWorld, previous.graph.items);
  // With no world delta both lookups describe the same immutable pre-relink cells.
  const locations = world === baseWorld ? previousLocations : groundLocations(world, graph.items, worldIndex);
  const oldTimers = new Set(baseWorld.所有计时器),
    timers = new Set(world.所有计时器);
  let next = world,
    changed = false;
  for (const { id, item, old } of replacements) {
    const before = previousLocations.get(id),
      location = locations.get(id);
    if (
      !exactLocation(old, before) ||
      !exactLocation(old, location) ||
      before.x !== location.x ||
      before.y !== location.y ||
      own(item, 'x') !== location.x ||
      own(item, 'y') !== location.y ||
      oldTimers.has(old) ||
      timers.has(old) ||
      timers.has(item)
    )
      continue;
    if (!changed) {
      invalidateNetworkWorldIndex(worldIndex);
      if (next === baseWorld) next = { ...next };
      if (next.地牢 === baseWorld.地牢) next.地牢 = next.地牢.slice();
      changed = true;
    }
    if (next.地牢[location.y] === baseWorld.地牢[location.y])
      next.地牢[location.y] = next.地牢[location.y].slice();
    let cell = next.地牢[location.y][location.x];
    if (cell === baseWorld.地牢[location.y][location.x]) {
      cell = Object.assign(Object.create(Object.getPrototypeOf(cell)), cell);
      next.地牢[location.y][location.x] = cell;
    }
    cell.关联物品 = item;
  }
  return { world: next, changed };
}

/** Keep the original exact cross-domain exception, using one ground index rather
 * than scanning the complete dungeon once for every private item overlap.
 */
export function validateNetworkPrivateWorldLinks(Type, self, graph, worldItems, world, worldIndex = null) {
  const overlaps = [...graph.items].filter(([id]) => worldItems.has(id));
  if (!overlaps.length) return;
  const locations = groundLocations(world, graph.items, worldIndex),
    inventory = new Set(self.inventory),
    timers = new Set(world.所有计时器);
  for (const [id, item] of overlaps)
    if (
      !nativeNpc(Type, item) ||
      worldItems.get(id) !== item ||
      !inventory.has(id) ||
      !exactLocation(item, locations.get(id)) ||
      timers.has(item)
    )
      throw new TypeError(`An item cannot be both private and on the floor: ${id}`);
}
