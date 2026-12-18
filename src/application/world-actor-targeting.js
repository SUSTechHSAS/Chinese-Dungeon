import { canPlayerMove, hasClearPlayerLine } from '../features/player/traversal.js';
import { findPlayerTargets } from '../features/player/targeting.js';
import { checkLineOfSight, findBreadthFirstPath, getStraightPath } from '../features/world/pathfinding.js';
import { shouldTickWorldSurvivalMonster } from './world-survival-stone.js';
import { isNativeAiName } from '../features/network/ai-identity.js';

const navigationByRuntime = new WeakMap();

/** Area weapons can inspect more cells than their initial target query; allies are not enemies. */
export function isWorldWeaponTarget(runtime, monster) {
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return false;
  const Part = runtime.types.巨人部位;
  if (
    typeof Part === 'function' &&
    monster instanceof Part &&
    monster.主体 &&
    (!(monster.主体.当前生命值 > 0) || runtime.state.world.怪物状态表?.get(monster.主体)?.类型 === '魅惑')
  )
    return false;
  return (
    monster?.当前生命值 > 0 &&
    !['宠物', '骷髅仆从', '追踪风弹弹头'].some(
      (name) => runtime.types[name] && monster instanceof runtime.types[name],
    ) &&
    runtime.state.world.怪物状态表?.get(monster)?.类型 !== '魅惑'
  );
}

/** A malformed range must never turn target acquisition or an area attack into an unbounded scan. */
export function boundWorldWeaponRange(runtime, range) {
  const size = runtime.state.world.地牢大小;
  if (!Number.isInteger(size) || size < 1 || !Number.isFinite(range) || range < 0) return 0;
  return Math.min(Math.floor(range), 2 * (size - 1));
}

function createNavigation(runtime, actor) {
  const terrain = {
    get size() {
      return runtime.state.world.地牢大小;
    },
    get cells() {
      return runtime.state.world.地牢;
    },
    get cellTypes() {
      return runtime.data.单元格类型;
    },
    get roomMap() {
      return runtime.state.world.房间地图;
    },
    get redBlueSwitch() {
      return runtime.state.world.红蓝开关状态;
    },
    get greenPurpleSwitch() {
      return runtime.state.world.绿紫开关状态;
    },
    get weather() {
      return runtime.state.world.当前天气效果;
    },
    get monsterStates() {
      return runtime.state.world.怪物状态表;
    },
    get activeMonsterState() {
      return runtime.data.怪物状态.活跃;
    },
    type: (name) => runtime.types[name],
  };
  const geometry = {
    get lineCells() {
      return runtime.rules.geometry.获取直线格子;
    },
    get moveDirection() {
      return runtime.rules.geometry.getMoveDirection;
    },
  };
  const paths = {
    quickLine: (fromX, fromY, toX, toY, maxSteps, ignoreItems = false) =>
      hasClearPlayerLine(actor, fromX, fromY, toX, toY, maxSteps, ignoreItems, terrain, geometry),
    canMove: (fromX, fromY, toX, toY, unknownRoomsBlock = false, ignoreItems = false) =>
      canPlayerMove(actor, fromX, fromY, toX, toY, unknownRoomsBlock, ignoreItems, terrain, paths),
    straightPath: getStraightPath,
    gridPath: (...args) => findBreadthFirstPath(ports, ...args),
    lineOfSight: (...args) => checkLineOfSight(ports, ...args),
    // A swap needs a walkable route, not a row of empty placement slots.
    // The selected item vacates its cell before landing. Other fences still block.
    canTranslocate(fromX, fromY, toX, toY) {
      const cells = terrain.cells;
      const target = cells[toY]?.[toX];
      if (!target || target.关联物品 instanceof runtime.types.烟雾) return false;
      const placement = {
        isAvailable(x, y) {
          const item = cells[y][x].关联物品;
          return (x === toX && y === toY && !target.关联怪物) || !(item instanceof runtime.types.栅栏);
        },
      };
      return findBreadthFirstPath(
        { ...ports, placement }, fromX, fromY, toX, toY, Infinity, false, true, true,
      );
    },
  };
  // The local navigation adapter reads the local player's boots and explored rooms. None of
  // these callbacks go through it, even when a ranged projectile falls back to a grid route.
  const ports = {
    world: {
      get size() {
        return terrain.size;
      },
      get dungeon() {
        return terrain.cells;
      },
      get roomMap() {
        return terrain.roomMap;
      },
      get visitedRooms() {
        return actor.visitedRooms;
      },
    },
    cellTypes: {
      get wall() {
        return terrain.cellTypes.墙壁;
      },
      get lockedDoor() {
        return terrain.cellTypes.上锁的门;
      },
      get upstairs() {
        return terrain.cellTypes.楼梯上楼;
      },
      get downstairs() {
        return terrain.cellTypes.楼梯下楼;
      },
    },
    types: {
      get smoke() {
        return runtime.types.烟雾;
      },
    },
    geometry: {
      get getMoveDirection() {
        return geometry.moveDirection;
      },
    },
    placement: {
      get isAvailable() {
        return runtime.rules.placement.位置是否可用;
      },
    },
    pathfinding: paths,
    movement: paths,
  };
  return {
    ...paths,
    targets(count, range, origin = actor.position) {
      const distance = boundWorldWeaponRange(runtime, range);
      if (
        !Number.isFinite(count) ||
        count <= 0 ||
        distance <= 0 ||
        !Number.isInteger(origin?.x) ||
        !Number.isInteger(origin?.y) ||
        origin.x < 0 ||
        origin.y < 0 ||
        origin.x >= terrain.size ||
        origin.y >= terrain.size
      )
        return { 怪物: null, 路径: null };
      return findPlayerTargets(
        actor,
        Math.min(Math.floor(count), terrain.size ** 2),
        distance,
        origin,
        terrain,
        paths,
        (monster) => isWorldWeaponTarget(runtime, monster) &&
          !(isNativeAiName(actor.id) && typeof runtime.types.巡逻怪物 === 'function' &&
            monster instanceof runtime.types.巡逻怪物),
      );
    },
  };
}

/** Only bindings are cached; actor fields, world data, equipment and rules remain live. */
export function getWorldActorNavigation(runtime, actor) {
  let navigation = navigationByRuntime.get(runtime);
  if (!navigation) navigationByRuntime.set(runtime, (navigation = new WeakMap()));
  if (!navigation.has(actor)) navigation.set(actor, createNavigation(runtime, actor));
  return navigation.get(actor);
}
