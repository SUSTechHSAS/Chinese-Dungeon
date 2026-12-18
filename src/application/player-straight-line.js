import { canMoveInStraightLine } from '../features/world/straight-line.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    world: {
      getDungeonSize: () => runtime.state.world.地牢大小,
    },
    movement: {
      getFeasibility: () => runtime.rules.movement.检查移动可行性,
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function checkStraightLineMovementForRuntime(
  runtime,
  fromX,
  fromY,
  toX,
  toY,
  未解锁房间视作障碍 = false,
) {
  return canMoveInStraightLine(fromX, fromY, toX, toY, 未解锁房间视作障碍, getPorts(runtime));
}
