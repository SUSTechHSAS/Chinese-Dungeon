import { runtimeDateNow } from './runtime-clock.js';
import { findMonsterKnockbackPosition } from '../features/monsters/knockback-position.js';
import { moveMonsterRandomly } from '../features/monsters/random-movement.js';
import { restoreMonsterBackground, saveMonsterPositionType } from '../world/monster-occupancy.js';
import { shouldTickWorldSurvivalMonster } from './world-survival-stone.js';

const localPorts = new WeakMap();

function getLocalMonsterPositionPorts(runtime) {
  if (!localPorts.has(runtime)) {
    localPorts.set(runtime, {
      world: {
        getCell: (y, x) => runtime.state.world.地牢[y][x],
        getMonsterAnimations: () => runtime.state.world.怪物动画状态,
        getDungeonSize: () => runtime.state.world.地牢大小,
        // With several players, whether one stands on the cell: flings keep players off each other.
        isBodyAt: (x, y) => {
          const bodies = runtime.players?.list() ?? [];
          return bodies.length > 1 && bodies.some((body) => body.position.x === x && body.position.y === y);
        },
      },
      data: {
        getItemCellType: () => runtime.data.单元格类型.物品,
        getMonsterCellType: () => runtime.data.单元格类型.怪物,
      },
      movement: {
        getFeasibility: () => runtime.rules.movement.检查移动可行性,
        getStraightLineFeasibility: () => runtime.rules.movement.检查直线移动可行性,
      },
      placement: {
        getAvailability: () => runtime.rules.placement.位置是否可用,
      },
      random: () => Reflect.apply(runtime.state.game.prng, undefined, []),
      getNow: () => runtimeDateNow(runtime),
    });
  }
  return localPorts.get(runtime);
}

export function restoreLocalMonsterBackground(runtime, monster) {
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return;
  return restoreMonsterBackground(monster, getLocalMonsterPositionPorts(runtime));
}

export function saveLocalMonsterPositionType(runtime, monster, x, y) {
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return;
  return saveMonsterPositionType(monster, x, y, getLocalMonsterPositionPorts(runtime));
}

export function moveLocalMonsterRandomly(runtime, monster) {
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return;
  return moveMonsterRandomly(monster, getLocalMonsterPositionPorts(runtime));
}

export function findLocalMonsterKnockbackPosition(
  runtime,
  monster,
  startX,
  startY,
  directionX,
  directionY,
  maxDistance,
) {
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return { x: startX, y: startY };
  return findMonsterKnockbackPosition(
    monster,
    startX,
    startY,
    directionX,
    directionY,
    maxDistance,
    getLocalMonsterPositionPorts(runtime),
  );
}
