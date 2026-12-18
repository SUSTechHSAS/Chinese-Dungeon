import { findGridPath, reachableGridCells, straightLinePath } from '../../world/grid-search.js';

const DIRECTIONS = Object.freeze([
  { dx: 0, dy: -1 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
  { dx: 1, dy: 0 },
]);

/**
 * Shared world navigation rules.  Player-only line checks and target selection
 * stay behind explicit callbacks supplied by the local application adapter;
 * this module owns the dungeon topology policies and generic traversals.
 */
export function getStraightPath(startX, startY, endX, endY) {
  return straightLinePath(startX, startY, endX, endY);
}

export function getReachableCells(ports, startX, startY, maxDistance) {
  return reachableGridCells(
    {
      size: ports.world.size,
      canTraverse: (x, y, nextX, nextY) => ports.movement.canMove.call(void 0, x, y, nextX, nextY),
    },
    startX,
    startY,
    maxDistance,
  );
}

function canTraverseDungeonEdge(ports, x, y, nextX, nextY, options) {
  const currentCell = ports.world.dungeon?.[y]?.[x];
  const nextCell = ports.world.dungeon?.[nextY]?.[nextX];
  // Missing snapshot rows/cells are unavailable terrain, not open passages.
  if (!currentCell?.墙壁 || !nextCell?.墙壁) return false;
  const currentWall = nextX > x ? '右' : nextX < x ? '左' : nextY > y ? '下' : '上';
  const oppositeWall = { 右: '左', 左: '右', 下: '上', 上: '下' }[currentWall];
  if (currentCell.墙壁[currentWall] || nextCell.墙壁[oppositeWall]) return false;

  const movement = ports.geometry.getMoveDirection.call(void 0, x, y, nextX, nextY);
  if (currentCell.isChallengeOneWay && movement !== currentCell.oneWayAllowedDirection) return false;
  if (nextCell.isOneWay && movement !== nextCell.oneWayAllowedDirection) return false;
  if (
    options.avoidStairs &&
    (nextCell.类型 === ports.cellTypes.downstairs || nextCell.类型 === ports.cellTypes.upstairs)
  )
    return false;
  if (
    [ports.cellTypes.wall, ports.cellTypes.lockedDoor].includes(nextCell.背景类型) ||
    (nextCell.关联物品?.类型 === '开关砖' && nextCell.关联物品?.阻碍怪物)
  )
    return false;
  if (options.unknownRoomsBlock) {
    const roomId = ports.world.roomMap?.[nextY]?.[nextX];
    if (roomId == null || (roomId !== -1 && !ports.world.visitedRooms?.has(roomId))) return false;
  }
  return !options.mustBeAvailable || ports.placement.isAvailable.call(void 0, nextX, nextY, false, true);
}

/** Same topology and radius as the ordinary BFS, shared by one multi-destination query. */
export function reachableDungeonCells(ports, startX, startY, maxSteps) {
  if (!ports.world.dungeon?.[startY]?.[startX]?.墙壁) return [];
  return reachableGridCells(
    {
      size: ports.world.size,
      canTraverse: (x, y, nx, ny) => canTraverseDungeonEdge(ports, x, y, nx, ny, {}),
    },
    startX,
    startY,
    maxSteps,
  );
}

export function findBreadthFirstPath(
  ports,
  startX,
  startY,
  endX,
  endY,
  maxSteps,
  returnPath = false,
  unknownRoomsBlock = false,
  mustBeAvailable = false,
  avoidStairs = false,
) {
  const dungeon = ports.world.dungeon;
  // Even a zero-length path must belong to an existing, initialized floor.
  if (!dungeon?.[startY]?.[startX]?.墙壁 || !dungeon?.[endY]?.[endX]?.墙壁) return returnPath ? [] : false;
  const path = findGridPath(
    {
      size: ports.world.size,
      canTraverse: (x, y, nextX, nextY) =>
        canTraverseDungeonEdge(ports, x, y, nextX, nextY, {
          unknownRoomsBlock,
          mustBeAvailable,
          avoidStairs,
        }),
    },
    startX,
    startY,
    endX,
    endY,
    maxSteps,
  );
  return returnPath ? path : path.length > 0;
}

/** Min-heap ordered by f, then by first insertion: the same order as v1535's stable re-sort. */
class OpenHeap {
  #items = [];
  get size() {
    return this.#items.length;
  }
  static #before(a, b) {
    return a.f < b.f || (a.f === b.f && a.seq < b.seq);
  }
  push(entry) {
    const items = this.#items;
    items.push(entry);
    let index = items.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (!OpenHeap.#before(items[index], items[parent])) break;
      [items[index], items[parent]] = [items[parent], items[index]];
      index = parent;
    }
  }
  pop() {
    const items = this.#items;
    const top = items[0];
    const last = items.pop();
    if (items.length > 0) {
      items[0] = last;
      let index = 0;
      for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let best = index;
        if (left < items.length && OpenHeap.#before(items[left], items[best])) best = left;
        if (right < items.length && OpenHeap.#before(items[right], items[best])) best = right;
        if (best === index) break;
        [items[index], items[best]] = [items[best], items[index]];
        index = best;
      }
    }
    return top;
  }
}

/**
 * A* over unit-cost moves. v1535 gave every edge cost 0, so the search was greedy on the heuristic,
 * returned needlessly long paths and never reached its maxSteps bound; it also re-sorted the whole
 * open list and scanned it linearly for every neighbour. Ties keep the original first-in order.
 */
export function findAStarPath(ports, startX, startY, endX, endY, maxSteps, pathfinder = null) {
  const size = ports.world.size;
  const keyOf = (x, y) => y * size + x;
  const open = new OpenHeap();
  const best = new Map();
  const closed = new Set();
  const isMiner = pathfinder && pathfinder.永久增益.some((buff) => buff.类型 === '矿工');
  const heuristic = (x, y) => Math.abs(x - endX) + Math.abs(y - endY);
  let sequence = 0;
  const start = { x: startX, y: startY, g: 0, h: 0, f: 0, parent: null, seq: sequence++ };
  open.push(start);
  best.set(keyOf(startX, startY), start);
  let processed = 0;

  while (open.size > 0) {
    const current = open.pop();
    const currentKey = keyOf(current.x, current.y);
    // A node improved after it was queued leaves a stale heap entry behind.
    if (best.get(currentKey) !== current || closed.has(currentKey)) continue;
    processed++;
    if (processed > 1500) return null;
    if (current.x === endX && current.y === endY) {
      const path = [];
      for (let node = current; node; node = node.parent) path.push({ x: node.x, y: node.y });
      return path.reverse();
    }

    closed.add(currentKey);
    if (current.g >= maxSteps) continue;
    for (const direction of DIRECTIONS) {
      const nextX = current.x + direction.dx;
      const nextY = current.y + direction.dy;
      const key = keyOf(nextX, nextY);
      if (nextX < 0 || nextX >= size || nextY < 0 || nextY >= size || closed.has(key)) continue;

      const nextCell = ports.world.dungeon[nextY]?.[nextX];
      if (!nextCell || ports.canEnter?.(nextCell, nextX, nextY) === false) continue;
      const sourceCell = ports.world.dungeon[current.y]?.[current.x];
      // Miners dig through walls; everyone else needs a legal adjacent move.
      if (nextCell.背景类型 === ports.cellTypes.wall || sourceCell?.背景类型 === ports.cellTypes.wall) {
        if (!isMiner && !ports.portals.canMoveAdjacent.call(void 0, current.x, current.y, nextX, nextY))
          continue;
      } else if (!ports.portals.canMoveAdjacent.call(void 0, current.x, current.y, nextX, nextY)) continue;
      if (
        [ports.cellTypes.lockedDoor].includes(nextCell.背景类型) ||
        (nextCell.关联物品?.类型 === '开关砖' && nextCell.关联物品?.阻碍怪物)
      )
        continue;

      const movement = ports.geometry.getMoveDirection.call(void 0, current.x, current.y, nextX, nextY);
      if (sourceCell?.isChallengeOneWay && movement !== sourceCell.oneWayAllowedDirection) continue;
      if (nextCell.isOneWay && movement !== nextCell.oneWayAllowedDirection) continue;

      const gScore = current.g + 1;
      const existing = best.get(key);
      if (!existing || gScore < existing.g) {
        const hScore = heuristic(nextX, nextY);
        const node = {
          x: nextX,
          y: nextY,
          g: gScore,
          h: hScore,
          f: gScore + hScore,
          parent: current,
          seq: existing ? existing.seq : sequence++,
        };
        best.set(key, node);
        open.push(node);
      }
    }
  }
  return null;
}

export function backtrackPath(predecessors, endX, endY) {
  const path = [];
  let currentX = endX;
  let currentY = endY;
  while (predecessors[currentY][currentX] !== null) {
    path.push({ x: currentX, y: currentY });
    const previous = predecessors[currentY][currentX];
    currentX = previous.x;
    currentY = previous.y;
  }
  path.push({ x: currentX, y: currentY });
  return path.reverse();
}

export function checkLineOfSight(ports, startX, startY, endX, endY, maxSteps = Infinity) {
  const distance = Math.abs(endX - startX) + Math.abs(endY - startY);
  if (distance > maxSteps) return false;
  const targetCell = ports.world.dungeon[endY]?.[endX];
  if (targetCell?.关联物品 instanceof ports.types.smoke && (startX !== endX || startY !== endY)) return false;
  if (startX === endX && startY === endY) return true;
  if (ports.pathfinding.quickLine.call(void 0, startX, startY, endX, endY, maxSteps)) return true;
  return findBreadthFirstPath(ports, startX, startY, endX, endY, maxSteps, false, true, true, false);
}

export function getMoveDirection(fromX, fromY, toX, toY) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const primary = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? '右' : '左') : dy > 0 ? '下' : '上';
  return {
    右: { 当前墙: '右', 反方向墙: '左' },
    左: { 当前墙: '左', 反方向墙: '右' },
    下: { 当前墙: '下', 反方向墙: '上' },
    上: { 当前墙: '上', 反方向墙: '下' },
  }[primary];
}
