import { createSokobanTypes } from '../features/world/sokoban-types.js';

const typesByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    data: {
      get tileTypes() {
        return runtime.data.瓦片类型;
      },
      get directions() {
        return runtime.data.方向;
      },
    },
    types: {
      get stateNode() {
        return runtime.types.状态节点;
      },
      get state() {
        return runtime.types.状态;
      },
      get solver() {
        return runtime.types.求解器;
      },
      get levelGenerator() {
        return runtime.types.关卡生成;
      },
      get qualityEvaluator() {
        return runtime.types.关卡质量评估器;
      },
    },
    random() {
      return Reflect.apply(runtime.state.game.prng, undefined, []);
    },
    schedule(callback, delay) {
      return Reflect.apply(runtime.platform.setTimeout, undefined, [callback, delay]);
    },
    get console() {
      return runtime.platform.console;
    },
  };
}

function getTypes(runtime) {
  let types = typesByRuntime.get(runtime);
  if (!types) {
    types = createSokobanTypes(createPorts(runtime));
    typesByRuntime.set(runtime, types);
  }
  return types;
}

export function getSokobanType(runtime, name) {
  return getTypes(runtime)[name];
}
