import {
  deferCentipedeBodyUntilPlaced,
  generateCentipedeColor,
  initializeCentipedeBody,
} from '../features/monsters/centipede-formation.js';
import { shouldTickWorldSurvivalMonster } from './world-survival-stone.js';

const localPorts = new WeakMap();

function getLocalPorts(runtime) {
  if (!localPorts.has(runtime)) {
    localPorts.set(runtime, {
      random: () => runtime.state.game.prng.call(void 0),
      getDungeonSize: () => runtime.state.world.地牢大小,
      isPositionAvailable: (...args) => runtime.rules.placement.位置是否可用.call(void 0, ...args),
      canMoveAdjacent: (...args) => runtime.rules.portals.快速检查相邻移动.call(void 0, ...args),
      createPart: (configuration) => new runtime.types.蜈蚣部位(configuration),
      placePart: (part, x, y) => runtime.rules.placement.放置怪物到单元格.call(void 0, part, x, y),
    });
  }
  return localPorts.get(runtime);
}

export function initializeLocalCentipedeBody(runtime, monster) {
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return;
  const world = runtime.state.world;
  if (world.地牢[monster.y]?.[monster.x]?.关联怪物 !== monster || !world.所有怪物.includes(monster)) return;
  // Explicit editor resizing also consumes any outstanding constructor intent.
  deferCentipedeBodyUntilPlaced(monster, null);
  return initializeCentipedeBody(monster, getLocalPorts(runtime));
}

export function deferLocalCentipedeBody(runtime, monster, configuration) {
  if (
    configuration.玩家放置 ||
    Object.hasOwn(configuration, '身体部位ID列表') ||
    monster.是分裂体 ||
    !Array.isArray(monster.身体部位) ||
    monster.身体部位.length > 0
  )
    return;
  deferCentipedeBodyUntilPlaced(monster, () => {
    monster.前置X = monster.x;
    monster.前置Y = monster.y;
    return initializeLocalCentipedeBody(runtime, monster);
  });
}

export function generateLocalCentipedeColor(runtime) {
  return generateCentipedeColor(() => runtime.state.game.prng.call(void 0));
}
