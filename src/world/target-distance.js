// This field is queried from arbitrary targets, not just the local player's position.
// The old algorithm expands nodes at distance 99 and can therefore label distance 100.
export const targetDistanceExpansionLimit = 99;
const targetDistanceDirections = [
  { dx: 1, dy: 0, wall: '右', opposite: '左' },
  { dx: -1, dy: 0, wall: '左', opposite: '右' },
  { dx: 0, dy: 1, wall: '下', opposite: '上' },
  { dx: 0, dy: -1, wall: '上', opposite: '下' },
];

// Each build owns its lazy obstacle test. Empty cells and wall-blocked items never resolve types.
function createTargetObstacleTest(types) {
  let PlacedObstacle, Obsidian;
  let classesRead = false;
  return (item) => {
    if (!classesRead) {
      PlacedObstacle = types.placedObstacle;
      Obsidian = types.obsidian;
      classesRead = true;
    }
    return (
      item instanceof PlacedObstacle || item instanceof Obsidian || (item.类型 === '开关砖' && item.阻碍怪物)
    );
  };
}

/**
 * Keep this policy separate from line-of-sight, player traversal and monster path admission.
 * Rebuilt after every player step: hoisted world/data reads and an indexed FIFO queue preserve
 * the distance-map-speed fix. Fixed cardinal branches remove per-node direction iterators and
 * dynamic wall-key dispatch. Keep right/left/down/up order and ALL live item/wall/type reads,
 * including already-visited neighbors: getters may change topology or throw. The lazy obstacle
 * predicate, queue, distance-100 labels and origin coercion stay invocation-local and unchanged.
 * No cell, field, queue or result data survives this invocation.
 */
export function createTargetDistanceMap(startX, startY, { world, data, types }) {
  const size = world.size;
  const dungeon = world.dungeon;
  const { 墙壁: wallType, 上锁的门: lockedDoorType } = data.cellTypes;
  const blocksItem = createTargetObstacleTest(types);
  const distances = Array.from({ length: size }, () => Array(size).fill(Infinity));
  const queue = [];
  distances[startY][startX] = 0;
  queue.push({ x: startX, y: startY, distance: 0 });
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    if (current.distance > targetDistanceExpansionLimit) continue;
    const cell = dungeon[current.y][current.x];
    const nextDistance = distances[current.y][current.x] + 1;
    neighbor: {
      const x = current.x + 1;
      const y = current.y + 0;
      if (x < 0 || x >= size || y < 0 || y >= size) break neighbor;
      const next = dungeon[y][x];
      const item = next.关联物品;
      if (
        cell.墙壁['右'] ||
        next.墙壁['左'] ||
        next.背景类型 === wallType ||
        next.背景类型 === lockedDoorType ||
        (item && blocksItem(item))
      )
        break neighbor;
      if (distances[y][x] > nextDistance) {
        distances[y][x] = nextDistance;
        queue.push({ x, y, distance: nextDistance });
      }
    }
    neighbor: {
      const x = current.x + -1;
      const y = current.y + 0;
      if (x < 0 || x >= size || y < 0 || y >= size) break neighbor;
      const next = dungeon[y][x];
      const item = next.关联物品;
      if (
        cell.墙壁['左'] ||
        next.墙壁['右'] ||
        next.背景类型 === wallType ||
        next.背景类型 === lockedDoorType ||
        (item && blocksItem(item))
      )
        break neighbor;
      if (distances[y][x] > nextDistance) {
        distances[y][x] = nextDistance;
        queue.push({ x, y, distance: nextDistance });
      }
    }
    neighbor: {
      const x = current.x + 0;
      const y = current.y + 1;
      if (x < 0 || x >= size || y < 0 || y >= size) break neighbor;
      const next = dungeon[y][x];
      const item = next.关联物品;
      if (
        cell.墙壁['下'] ||
        next.墙壁['上'] ||
        next.背景类型 === wallType ||
        next.背景类型 === lockedDoorType ||
        (item && blocksItem(item))
      )
        break neighbor;
      if (distances[y][x] > nextDistance) {
        distances[y][x] = nextDistance;
        queue.push({ x, y, distance: nextDistance });
      }
    }
    neighbor: {
      const x = current.x + 0;
      const y = current.y + -1;
      if (x < 0 || x >= size || y < 0 || y >= size) break neighbor;
      const next = dungeon[y][x];
      const item = next.关联物品;
      if (
        cell.墙壁['上'] ||
        next.墙壁['下'] ||
        next.背景类型 === wallType ||
        next.背景类型 === lockedDoorType ||
        (item && blocksItem(item))
      )
        break neighbor;
      if (distances[y][x] > nextDistance) {
        distances[y][x] = nextDistance;
        queue.push({ x, y, distance: nextDistance });
      }
    }
  }
  return distances;
}

/**
 * Monster chasing only needs the target's attack-distance contour. Keep this as a bounded BFS
 * instead of allocating a full dungeon distance map for every monster targeting another player.
 */
export function createTargetDistanceRing(startX, startY, maxDistance, { world, data, types }) {
  if (maxDistance < 0 || maxDistance > targetDistanceExpansionLimit + 1) return new Set();

  const size = world.size;
  const dungeon = world.dungeon;
  const { 墙壁: wallType, 上锁的门: lockedDoorType } = data.cellTypes;
  const blocksItem = createTargetObstacleTest(types);
  const start = startY * size + startX;
  const queue = [start];
  const visited = new Set([start]);
  let head = 0;
  let distance = 0;

  while (distance < maxDistance) {
    const layerEnd = queue.length;
    if (head === layerEnd) return new Set();
    while (head < layerEnd) {
      const current = queue[head++];
      const y = Math.floor(current / size);
      const x = current - y * size;
      const cell = dungeon[y][x];
      for (const direction of targetDistanceDirections) {
        const nextX = x + direction.dx;
        const nextY = y + direction.dy;
        if (nextX < 0 || nextX >= size || nextY < 0 || nextY >= size) continue;
        const next = dungeon[nextY][nextX];
        const item = next.关联物品;
        if (
          cell.墙壁[direction.wall] ||
          next.墙壁[direction.opposite] ||
          next.背景类型 === wallType ||
          next.背景类型 === lockedDoorType ||
          (item && blocksItem(item))
        )
          continue;
        const key = nextY * size + nextX;
        if (!visited.has(key)) {
          visited.add(key);
          queue.push(key);
        }
      }
    }
    distance++;
    if (distance === maxDistance) return new Set(queue.slice(layerEnd));
  }

  return visited;
}
