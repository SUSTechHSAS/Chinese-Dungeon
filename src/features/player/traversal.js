import { getActiveEquipment } from './equipment-query.js';
import { getLineCells, getMoveDirection } from '../world/grid-geometry.js';

const oppositeWalls = Object.freeze({
  右: ['左', '右'],
  左: ['右', '左'],
  下: ['上', '下'],
  上: ['下', '上'],
});

// The line scan reads the live terrain once per call (cells, size, blocking types) and checks the
// actor's sneaking boots at most once: none of these change while one line is walked.
function lineScanTerrain(actor, startX, startY, terrain) {
  const cellTypes = terrain.cellTypes;
  let sneaking;
  return {
    cells: terrain.cells,
    size: terrain.size,
    wall: cellTypes.墙壁,
    lockedDoor: cellTypes.上锁的门,
    fence: terrain.type('栅栏'),
    get sneakingAwayFromStart() {
      if (sneaking === undefined) {
        sneaking =
          getActiveEquipment(actor).some((item) => item instanceof terrain.type('潜行靴子')) &&
          !(actor.position.x === startX && actor.position.y === startY);
      }
      return sneaking;
    },
  };
}

function blocksLineCell(cell, ignoreItems, scan) {
  if (
    (cell.背景类型 === scan.wall ||
      cell.背景类型 === scan.lockedDoor ||
      (cell.关联物品?.类型 === '开关砖' && cell.关联物品?.阻碍怪物) ||
      cell.关联物品 instanceof scan.fence) &&
    !ignoreItems
  )
    return true;
  return !!(cell.关联物品 && scan.sneakingAwayFromStart);
}

function crossesLineWall(previous, current, cells, heading) {
  const directions = [];
  if (current.x > previous.x) directions.push('右');
  else if (current.x < previous.x) directions.push('左');
  if (current.y > previous.y) directions.push('下');
  else if (current.y < previous.y) directions.push('上');
  for (const direction of directions) {
    const [entry, exit] = oppositeWalls[direction];
    if (cells[current.y][current.x].墙壁[entry]) return true;
    const source = cells[previous.y]?.[previous.x];
    if (!source || source.墙壁[exit] ||
        (source.isChallengeOneWay && heading !== source.oneWayAllowedDirection)) return true;
  }
  return false;
}

/** Geometry callbacks and terrain are live ports; equipment and origin belong to this actor. */
export function hasClearPlayerLine(
  actor,
  startX,
  startY,
  endX,
  endY,
  maxSteps,
  ignoreItems,
  terrain,
  geometry,
) {
  if (!Number.isSafeInteger(startX) || !Number.isSafeInteger(startY) ||
      !Number.isSafeInteger(endX) || !Number.isSafeInteger(endY) ||
      startX < 0 || startY < 0 || endX < 0 || endY < 0) return false;
  if (Math.abs(endX - startX) + Math.abs(endY - startY) > maxSteps) return false;
  if (startX === endX && startY === endY) return true;
  const path = geometry.lineCells.call(void 0, startX, startY, endX, endY);
  if (path.length - 1 > maxSteps) return false;
  const scan = lineScanTerrain(actor, startX, startY, terrain);
  for (let i = 1; i < path.length; i++) {
    const previous = path[i - 1];
    const current = path[i];
    if (current.x < 0 || current.x >= scan.size || current.y < 0 || current.y >= scan.size) return false;
    const cell = scan.cells[current.y]?.[current.x];
    if (!cell || blocksLineCell(cell, ignoreItems, scan)) return false;
    const direction = geometry.moveDirection.call(void 0, previous.x, previous.y, current.x, current.y);
    if (cell.isOneWay && direction !== cell.oneWayAllowedDirection) return false;
    if (crossesLineWall(previous, current, scan.cells, direction)) return false;
  }
  return true;
}

function blocksDestination(cell, ignoreItems, terrain) {
  if (cell?.关联物品 && !ignoreItems) {
    if (cell.关联物品 instanceof terrain.type('红砖块') && terrain.redBlueSwitch === '红') return true;
    if (cell.关联物品 instanceof terrain.type('蓝砖块') && terrain.redBlueSwitch === '蓝') return true;
    if (cell.关联物品 instanceof terrain.type('绿砖块') && terrain.greenPurpleSwitch === '绿') return true;
    if (cell.关联物品 instanceof terrain.type('紫砖块') && terrain.greenPurpleSwitch === '紫') return true;
    if (cell.关联物品 instanceof terrain.type('栅栏')) return true;
  }
  return false;
}

function blocksDiagonalCell(actor, x, y, direction, unknownRoomsBlock, ignoreItems, terrain) {
  const current = terrain.cells[y]?.[x];
  const previous = terrain.cells[y - direction.dy]?.[x - direction.dx];
  if (!current || !previous) return true;
  if (previous.isChallengeOneWay || current.isOneWay || current.isChallengeOneWay) {
    if (direction.dx && direction.dy) return true;
    const heading = getMoveDirection(0, 0, direction.dx, direction.dy);
    if (previous.isChallengeOneWay && previous.oneWayAllowedDirection !== heading) return true;
    if ((current.isOneWay || current.isChallengeOneWay) && current.oneWayAllowedDirection !== heading) return true;
  }
  if (direction.dy !== 0) {
    if (previous.墙壁[direction.dy > 0 ? '下' : '上'] || current.墙壁[direction.dy > 0 ? '上' : '下'])
      return true;
  }
  if (direction.dx !== 0 && (previous.墙壁[direction.dx > 0 ? '右' : '左'] || current.墙壁[direction.dx > 0 ? '左' : '右']))
    return true;
  if (current.关联物品?.类型 === '开关砖' && current.关联物品?.阻碍怪物 && !ignoreItems) return true;
  if (current.关联物品 instanceof terrain.type('栅栏') && !ignoreItems) return true;
  if ([terrain.cellTypes.墙壁, terrain.cellTypes.上锁的门].includes(current.背景类型)) return true;
  return !!(
    terrain.roomMap[y][x] !== 0 &&
    terrain.roomMap[y][x] !== -1 &&
    !actor.visitedRooms.has(terrain.roomMap[y][x]) &&
    unknownRoomsBlock
  );
}

/** The quick-line port must be bound to the same actor. */
export function canPlayerMove(actor, fromX, fromY, toX, toY, unknownRoomsBlock, ignoreItems, terrain, paths) {
  if (!Number.isSafeInteger(fromX) || !Number.isSafeInteger(fromY) ||
      !Number.isSafeInteger(toX) || !Number.isSafeInteger(toY)) return false;
  if (toX < 0 || toX >= terrain.size || toY < 0 || toY >= terrain.size) return false;
  if (fromX < 0 || fromX >= terrain.size || fromY < 0 || fromY >= terrain.size) return false;
  const target = terrain.cells[toY]?.[toX];
  if (!target || blocksDestination(target, ignoreItems, terrain)) return false;
  const dx = toX - fromX;
  const dy = toY - fromY;
  const direction = { dx: dx !== 0 ? (dx > 0 ? 1 : -1) : 0, dy: dy !== 0 ? (dy > 0 ? 1 : -1) : 0 };
  if (Math.abs(dx) == 0 || Math.abs(dy) == 0) {
    return paths.quickLine.call(
      void 0,
      fromX,
      fromY,
      toX,
      toY,
      Math.max(Math.abs(dx), Math.abs(dy)),
      ignoreItems,
    );
  }
  if (Math.abs(dx) !== Math.abs(dy)) {
    const cells = getLineCells(fromX, fromY, toX, toY);
    for (let i = 1; i < cells.length; i++) {
      const { x, y } = cells[i];
      direction.dx = x - cells[i - 1].x;
      direction.dy = y - cells[i - 1].y;
      if (blocksDiagonalCell(actor, x, y, direction, unknownRoomsBlock, ignoreItems, terrain)) return false;
    }
    return true;
  }
  let x = fromX;
  let y = fromY;
  while (x !== toX || y !== toY) {
    x += direction.dx;
    y += direction.dy;
    if (blocksDiagonalCell(actor, x, y, direction, unknownRoomsBlock, ignoreItems, terrain)) return false;
  }
  return true;
}
