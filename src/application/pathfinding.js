import { checkLocalPlayerLine, findPlayerTargetsForRuntime } from './player-navigation.js';
import {
  backtrackPath,
  checkLineOfSight,
  findAStarPath,
  findBreadthFirstPath,
  getMoveDirection,
  getReachableCells,
  getStraightPath,
  reachableDungeonCells,
} from '../features/world/pathfinding.js';
import { createTargetDistanceMap, createTargetDistanceRing } from '../world/target-distance.js';
import { getLocalActor } from './actor-directory.js';
import { isMazeFloor, monsterRouteBudget } from '../features/monsters/navigation.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const world = {};
  for (const [name, key] of [
    ['size', '地牢大小'],
    ['dungeon', '地牢'],
    ['roomMap', '房间地图'],
    ['visitedRooms', '已访问房间'],
  ])
    Object.defineProperty(world, name, { enumerable: true, get: () => runtime.state.world[key] });

  return {
    world,
    cellTypes: {
      get wall() {
        return runtime.data.单元格类型.墙壁;
      },
      get lockedDoor() {
        return runtime.data.单元格类型.上锁的门;
      },
      get upstairs() {
        return runtime.data.单元格类型.楼梯上楼;
      },
      get downstairs() {
        return runtime.data.单元格类型.楼梯下楼;
      },
    },
    types: {
      get smoke() {
        return runtime.types.烟雾;
      },
    },
    movement: {
      get canMove() {
        return runtime.rules.movement.检查移动可行性;
      },
    },
    placement: {
      get isAvailable() {
        return runtime.rules.placement.位置是否可用;
      },
    },
    geometry: {
      get getMoveDirection() {
        return runtime.rules.geometry.getMoveDirection;
      },
    },
    portals: {
      get canMoveAdjacent() {
        return runtime.rules.portals.快速检查相邻移动;
      },
    },
    pathfinding: {
      quickLine(...args) {
        return runtime.rules.pathfinding.快速直线检查.call(void 0, ...args);
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function getLocalTargetDistanceMap(runtime, startX, startY) {
  // Statement 281 remains in world/pathfinding for its arbitrary-target policy.
  return runtime.rules.input.生成玩家距离图.call(void 0, startX, startY);
}

function createLocalTargetDistancePorts(runtime) {
  return {
    world: {
      get size() {
        return runtime.state.world.地牢大小;
      },
      get dungeon() {
        return runtime.state.world.地牢;
      },
    },
    data: {
      get cellTypes() {
        return runtime.data.单元格类型;
      },
    },
    types: {
      get placedObstacle() {
        return runtime.types.已放置的障碍物;
      },
      get obsidian() {
        return runtime.types.黑曜石;
      },
    },
  };
}

export function createLocalTargetDistanceMap(runtime, startX, startY) {
  return createTargetDistanceMap(startX, startY, createLocalTargetDistancePorts(runtime));
}

export function createLocalTargetDistanceRing(runtime, startX, startY, maxDistance) {
  return createTargetDistanceRing(startX, startY, maxDistance, createLocalTargetDistancePorts(runtime));
}

export function getLocalSurroundingMonsters(runtime, actor, count = 1, range = null, origin) {
  return findPlayerTargetsForRuntime(runtime, actor, count, range, origin);
}

export function getLocalStraightPath(runtime, startX, startY, endX, endY) {
  return getStraightPath(startX, startY, endX, endY);
}

export function getLocalReachableCells(runtime, startX, startY, maxDistance) {
  return getReachableCells(getPorts(runtime), startX, startY, maxDistance);
}

export function getLocalReachableDungeonCells(runtime, startX, startY, maxDistance) {
  return reachableDungeonCells(getPorts(runtime), startX, startY, maxDistance);
}

export function getLocalBreadthFirstPath(runtime, ...args) {
  return findBreadthFirstPath(getPorts(runtime), ...args);
}

export function getLocalAStarPath(runtime, startX, startY, endX, endY, maxSteps, pathfinder = null) {
  const ports = getPorts(runtime);
  if (!pathfinder || !isMazeFloor(runtime.state.world))
    return findAStarPath(ports, startX, startY, endX, endY, maxSteps, pathfinder);
  const mazePorts = {
    ...ports,
    canEnter(cell, x, y) {
      if (x === endX && y === endY) return true;
      return (
        (!cell.关联怪物 || cell.关联怪物.主体 === pathfinder) &&
        !cell.关联物品?.阻碍怪物 &&
        !(cell.关联物品 instanceof runtime.types.烟雾) &&
        cell.类型 !== ports.cellTypes.upstairs &&
        cell.类型 !== ports.cellTypes.downstairs
      );
    },
  };
  const budget = monsterRouteBudget(maxSteps, true);
  return findAStarPath(mazePorts, startX, startY, endX, endY, budget, pathfinder);
}

export function getLocalBacktrackPath(runtime, predecessors, endX, endY) {
  return backtrackPath(predecessors, endX, endY);
}

export function getLocalLineOfSight(runtime, startX, startY, endX, endY, maxSteps = Infinity) {
  return checkLineOfSight(getPorts(runtime), startX, startY, endX, endY, maxSteps);
}

export function getLocalQuickLine(runtime, startX, startY, endX, endY, maxSteps, ignoreItems = false) {
  return checkLocalPlayerLine(runtime, startX, startY, endX, endY, maxSteps, ignoreItems);
}

export function getLocalMoveDirection(runtime, fromX, fromY, toX, toY) {
  return getMoveDirection(fromX, fromY, toX, toY);
}

export function getLocalPlayerContextForPathfinding(runtime) {
  return getLocalActor(runtime);
}
