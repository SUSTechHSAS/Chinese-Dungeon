import { runtimeDateNow } from './runtime-clock.js';

import {
  findCentipedePath,
  findSingleCentipedePath,
  fleeCentipede,
  isCentipedeSelfCollision,
  moveCentipede,
  moveCentipedePart,
  reverseCentipede,
  tryCentipedePartTurn,
} from '../features/monsters/centipede-movement.js';
import { getLocalActor } from './actor-directory.js';
import { shouldTickWorldSurvivalMonster } from './world-survival-stone.js';

const localPorts = new WeakMap();

function getPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const world = {};
    for (const [name, key] of [
      ['dungeon', '地牢'],
      ['dungeonSize', '地牢大小'],
      ['monsterAnimationState', '怪物动画状态'],
    ])
      Object.defineProperty(world, name, { get: () => runtime.state.world[key] });

    const data = {};
    for (const [name, key] of [
      ['wall', '墙壁'],
      ['lockedDoor', '上锁的门'],
      ['monsterCell', '怪物'],
    ])
      Object.defineProperty(data, name, { get: () => runtime.data.单元格类型[key] });

    localPorts.set(runtime, {
      world,
      data,
      effects: {
        random: () => runtime.state.game.prng.call(void 0),
        getAdjacentMoveCheck: () => runtime.rules.portals.快速检查相邻移动,
        now: () => runtimeDateNow(runtime),
      },
      monster: {
        getSelfCollision: (monster) => monster._isSelfCollision,
        getSinglePath: (monster) => monster._findSinglePath,
        getFindPath: (monster) => monster.寻找蜈蚣路径,
        getReverse: (monster) => monster.反转,
        getRestoreBackground: (monster) => monster.恢复背景类型,
        getSavePositionType: (monster) => monster.保存新位置类型,
        getExecuteMove: (part) => part.执行移动,
        getTakeDamage: (part) => part.受伤,
      },
    });
  }
  return localPorts.get(runtime);
}

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Centipede movement requires this runtime local actor');
  return getPorts(runtime);
}

export function isLocalCentipedeSelfCollision(runtime, nextX, nextY, path, bodyParts) {
  return isCentipedeSelfCollision(nextX, nextY, path, bodyParts);
}

export function findLocalCentipedeSinglePath(runtime, monster, start, end, bodyParts) {
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return null;
  return findSingleCentipedePath(monster, start, end, bodyParts, getPorts(runtime));
}

export function findLocalCentipedePath(runtime, monster, target) {
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return { path: null, needsReversal: false };
  return findCentipedePath(monster, target, getPorts(runtime));
}

export function reverseLocalCentipede(runtime, monster) {
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return;
  return reverseCentipede(monster, getPorts(runtime));
}

export function moveLocalCentipede(runtime, actor, monster, fleeing = false) {
  const ports = requireLocalActor(runtime, actor);
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return;
  return fleeing ? fleeCentipede(monster, ports) : moveCentipede(actor, monster, ports);
}

export function moveLocalCentipedePart(runtime, part) {
  if (shouldTickWorldSurvivalMonster(runtime, part) === false) return;
  return moveCentipedePart(part, getPorts(runtime));
}

export function tryLocalCentipedePartTurn(runtime, part) {
  if (shouldTickWorldSurvivalMonster(runtime, part) === false) return;
  return tryCentipedePartTurn(part, getPorts(runtime));
}
