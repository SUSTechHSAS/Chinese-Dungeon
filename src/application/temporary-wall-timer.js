import { restoreTemporaryWall } from '../features/world/temporary-wall-timer.js';

export const id = 'application/temporary-wall-timer';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const world = {};
  Object.defineProperties(world, {
    dungeon: { get: () => runtime.state.world.地牢 },
    allTimers: {
      get: () => runtime.state.world.所有计时器,
      set: (value) => {
        runtime.state.world.所有计时器 = value;
      },
    },
  });

  return {
    world,
    rooms: {
      generateWalls: () => Reflect.apply(runtime.rules.rooms.生成墙壁, undefined, []),
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function restoreTemporaryWallForRuntime(runtime, timer) {
  restoreTemporaryWall(timer, getPorts(runtime));
}
