import { findMazeDungeonPlacement } from '../features/world/maze-dungeon-placement.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const world = {};
  for (const [name, key] of [
    ['dungeonSize', '地牢大小'],
    ['roomMap', '房间地图'],
    ['visitedRooms', '已访问房间'],
  ]) {
    Object.defineProperty(world, name, {
      enumerable: true,
      get: () => runtime.state.world[key],
    });
  }
  return {
    world,
    placement: {
      get isAvailable() {
        return runtime.rules.placement.位置是否可用;
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function findMazeDungeonPlacementWithRuntime(runtime, centerX, centerY) {
  return findMazeDungeonPlacement(getPorts(runtime), centerX, centerY);
}
