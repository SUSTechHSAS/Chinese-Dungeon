import { canPlayerMove, hasClearPlayerLine } from '../features/player/traversal.js';
import { findPlayerTargets } from '../features/player/targeting.js';
import { getLocalActor } from './actor-directory.js';

const localAdapters = new WeakMap();

function navigationTerrain(runtime) {
  return {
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
}

function navigationPaths(runtime) {
  // Keep live registry lookups (including function-before-argument evaluation).
  // These compatibility callbacks are local-only, not remote-actor implementations.
  return {
    get quickLine() {
      return runtime.rules.pathfinding.快速直线检查;
    },
    get lineOfSight() {
      return runtime.rules.pathfinding.检查视线;
    },
    get straightPath() {
      return runtime.rules.pathfinding.获取直线路径;
    },
    get gridPath() {
      return runtime.rules.pathfinding.广度优先搜索路径;
    },
    get lineCells() {
      return runtime.rules.geometry.获取直线格子;
    },
    get moveDirection() {
      return runtime.rules.geometry.getMoveDirection;
    },
  };
}

export function checkLocalPlayerLine(runtime, startX, startY, endX, endY, maxSteps, ignoreItems) {
  const { terrain, paths } = localNavigation(runtime);
  return hasClearPlayerLine(
    getLocalActor(runtime),
    startX,
    startY,
    endX,
    endY,
    maxSteps,
    ignoreItems,
    terrain,
    paths,
  );
}

export function checkLocalPlayerMove(runtime, fromX, fromY, toX, toY, unknownRoomsBlock, ignoreItems) {
  const { terrain, paths } = localNavigation(runtime);
  return canPlayerMove(
    getLocalActor(runtime),
    fromX,
    fromY,
    toX,
    toY,
    unknownRoomsBlock,
    ignoreItems,
    terrain,
    paths,
  );
}

function assertLocalPlayerActor(runtime, actor) {
  if (actor == null) throw new TypeError('Player targeting requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Player targeting only supports this runtime local actor');
}

/** Bind the current live target rule to the actor requesting its local capability. */
export function getLocalPlayerTargetQuery(runtime, actor) {
  assertLocalPlayerActor(runtime, actor);
  const targetRule = runtime.rules.pathfinding.获取周围怪物;
  if (typeof targetRule !== 'function') return targetRule;
  const targetCall = targetRule.call;
  if (typeof targetCall !== 'function') return targetRule;
  const withActor = (args) => {
    const forwarded = [...args];
    if (forwarded.length < 3) forwarded.length = 3;
    forwarded[3] = actor;
    return forwarded;
  };
  const query = (...args) => Reflect.apply(targetRule, undefined, withActor(args));
  Object.defineProperty(query, 'call', {
    value: (thisArg, ...args) => Reflect.apply(targetCall, targetRule, [thisArg, ...withActor(args)]),
  });
  return query;
}

export function findPlayerTargetsForRuntime(runtime, actor, count, range, origin) {
  assertLocalPlayerActor(runtime, actor);
  const targetOrigin = origin === undefined ? actor.position : origin;
  const { terrain, paths } = localNavigation(runtime);
  return findPlayerTargets(actor, count, range, targetOrigin, terrain, paths);
}

function localNavigation(runtime) {
  if (!localAdapters.has(runtime)) {
    // Only accessor bindings are cached; world, actor and callback replacements stay live.
    localAdapters.set(runtime, { terrain: navigationTerrain(runtime), paths: navigationPaths(runtime) });
  }
  return localAdapters.get(runtime);
}
