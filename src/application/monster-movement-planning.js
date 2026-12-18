import {
  checkMonsterMovementFeasibility,
  isMonsterPositionValid,
  planMonsterMovement,
} from '../features/monsters/movement-planning.js';
import { shouldTickWorldSurvivalMonster } from './world-survival-stone.js';
import { getMonsterVisitedRooms } from './monster-exploration.js';

const localPorts = new WeakMap();

function getPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const world = {};
    Object.defineProperties(world, {
      dungeon: { get: () => runtime.state.world.地牢 },
      dungeonSize: { get: () => runtime.state.world.地牢大小 },
      roomMap: { get: () => runtime.state.world.房间地图 },
      rooms: { get: () => runtime.state.world.房间列表 },
      visitedRooms: { get: () => getMonsterVisitedRooms(runtime) },
      gameStatus: { get: () => runtime.state.game.游戏状态 },
    });

    const data = {};
    Object.defineProperty(data, 'cellTypes', { get: () => runtime.data.单元格类型 });

    const types = {};
    Object.defineProperties(types, {
      placedObstacle: { get: () => runtime.types.已放置的障碍物 },
      obsidian: { get: () => runtime.types.黑曜石 },
      smoke: { get: () => runtime.types.烟雾 },
    });

    const effects = {
      getMovementDirection() {
        return runtime.rules.pathfinding.获取移动方向;
      },
    };

    localPorts.set(runtime, { world, data, types, effects });
  }
  return localPorts.get(runtime);
}

export function planLocalMonsterMovement(runtime, monster) {
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return null;
  return planMonsterMovement(monster, getPorts(runtime));
}

export function checkLocalMonsterMovementFeasibility(runtime, monster, fromX, fromY, toX, toY) {
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return false;
  return checkMonsterMovementFeasibility(monster, fromX, fromY, toX, toY, getPorts(runtime));
}

export function isLocalMonsterPositionValid(runtime, monster, x, y) {
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return false;
  return isMonsterPositionValid(monster, x, y, getPorts(runtime));
}
