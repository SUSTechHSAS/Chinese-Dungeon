import { generateRedBlueSwitchPuzzle, traceDistancePath } from '../features/world/red-blue-switch-puzzle.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    game: {
      get prng() {
        return runtime.state.game.prng;
      },
    },
    world: {
      get dungeon() {
        return runtime.state.world.地牢;
      },
      get dungeonSize() {
        return runtime.state.world.地牢大小;
      },
      get roomList() {
        return runtime.state.world.房间列表;
      },
      get roomMap() {
        return runtime.state.world.房间地图;
      },
    },
    cellTypes: {
      get corridor() {
        return runtime.data.单元格类型.走廊;
      },
    },
    types: {
      get redBlueSwitch() {
        return runtime.types.红蓝开关;
      },
      get redBlock() {
        return runtime.types.红砖块;
      },
      get blueBlock() {
        return runtime.types.蓝砖块;
      },
    },
    generation: {
      get tracePath() {
        return runtime.rules.generation.回溯路径;
      },
    },
    placement: {
      get placeItemInRoom() {
        return runtime.rules.placement.放置物品到房间;
      },
      get placeItemInCell() {
        return runtime.rules.placement.放置物品到单元格;
      },
    },
    get console() {
      return runtime.platform.console;
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function traceDistancePathWithRuntime(runtime, endX, endY, distanceMap) {
  return traceDistancePath(getPorts(runtime), endX, endY, distanceMap);
}

export function generateRedBlueSwitchPuzzleWithRuntime(runtime, distanceMap) {
  return generateRedBlueSwitchPuzzle(getPorts(runtime), distanceMap);
}
