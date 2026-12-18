import {
  findMonsterPath,
  findMonsterTargetPath,
  findMonsterEscape,
} from '../features/monsters/navigation.js';
import { getLocalActor } from './actor-directory.js';
import { getMonsterVisitedRooms } from './monster-exploration.js';
import { createLocalTargetDistanceRing } from './pathfinding.js';

const localScopes = new WeakMap();
const localPorts = new WeakMap();

function navigationPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const world = {};
    for (const [name, key] of [
      ['size', '地牢大小'],
      ['dungeon', '地牢'],
      ['roomMap', '房间地图'],
      ['rooms', '房间列表'],
    ])
      Object.defineProperty(world, name, { get: () => runtime.state.world[key] });
    Object.defineProperty(world, 'visitedRooms', {
      get: () => (runtime.players?.localIsObserver === true ? getMonsterVisitedRooms(runtime) : undefined),
    });
    localPorts.set(runtime, {
      world,
      data: {
        get cellTypes() {
          return runtime.data.单元格类型;
        },
      },
      types: {
        get smoke() {
          return runtime.types.烟雾;
        },
      },
      effects: {
        getDistanceMap: () => runtime.rules.input.生成玩家距离图,
        getTargetDistanceRing: (_actor, x, y, distance) =>
          createLocalTargetDistanceRing(runtime, x, y, distance),
        getMoveDirection: () => runtime.rules.geometry.getMoveDirection,
        getCanMove: () => runtime.rules.movement.检查移动可行性,
        getPositionValid: (_actor, monster) => monster.位置合法,
      },
    });
  }
  return localPorts.get(runtime);
}

/** Explicit-actor adapter for an already-bound local runtime; this does not register remote providers. */
export function getLocalMonsterNavigationPorts(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Monster navigation requires this runtime local actor');
  return { actor, ports: navigationPorts(runtime) };
}

function localNavigationScope(runtime) {
  if (!localScopes.has(runtime)) {
    localScopes.set(runtime, getLocalMonsterNavigationPorts(runtime, getLocalActor(runtime)));
  }
  return localScopes.get(runtime);
}

/** Compatibility methods remain local; independent callers supply an explicit actor and ports. */
export function findLocalMonsterPath(runtime, monster, targetX, targetY) {
  const { actor, ports } = localNavigationScope(runtime);
  return findMonsterPath(actor, monster, targetX, targetY, ports);
}

export function findMonsterTargetPathForRuntime(runtime, monster, targetX, targetY) {
  return findMonsterTargetPath(monster, targetX, targetY, {
    pathfinding: {
      getAStarPath: () => runtime.rules.pathfinding.A星寻路,
    },
  });
}

export function findLocalMonsterEscape(runtime, monster, targetX, targetY, range) {
  const { actor, ports } = localNavigationScope(runtime);
  return findMonsterEscape(actor, monster, targetX, targetY, range, ports);
}
