import { resolveWeaponContext, resolveWeaponScope } from './weapon-domain.js';
import { assertItemOwner } from '../features/items/ownership.js';
import { findBoomerangTarget, getBoomerangPath, useBoomerang } from '../features/combat/boomerang.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';

function createLocalBoomerangGeometryPorts(runtime, item) {
  const read = (name) => {
    switch (name) {
      case 'getFinalWeaponAttackRange':
        return resolveWeaponContext(item, runtime).ports.getFinalWeaponAttackRange(item);
      case 'getRandom':
        return runtime.state.game.prng;
      case 'getSize':
        return runtime.state.world.地牢大小;
      case 'getDungeon':
        return runtime.state.world.地牢;
      case 'getCanStep':
        return runtime.rules.movement.检查移动可行性;
      case 'getWallType':
        return runtime.data.单元格类型.墙壁;
      case 'getActiveMonsterState':
        return runtime.data.怪物状态.活跃;
      default:
        throw new TypeError(`Unknown boomerang geometry port: ${name}`);
    }
  };
  return {
    read,
    invoke(name, getArgs) {
      const selected = read(name);
      return Reflect.apply(selected, undefined, getArgs());
    },
  };
}

export function getBoomerangPathForRuntime(runtime, item, startX, startY, targetX, targetY) {
  return getBoomerangPath(
    item,
    startX,
    startY,
    targetX,
    targetY,
    createLocalBoomerangGeometryPorts(runtime, item),
  );
}

export function findBoomerangTargetForRuntime(runtime, item, user) {
  return findBoomerangTarget(item, user, createLocalBoomerangGeometryPorts(runtime, item));
}

export function useBoomerangForRuntime(runtime, item, actor, targets, paths, user) {
  if (actor == null) throw new TypeError('Boomerang requires an explicit actor');
  if (actor !== getLocalActor(runtime) && !isWorldActor(runtime, actor))
    throw new TypeError('Boomerang only supports this runtime local actor');
  assertItemOwner(actor, item);
  const scope = resolveWeaponScope(item, runtime);
  if (scope.actor !== actor) throw new TypeError('Boomerang received a foreign weapon scope');
  return useBoomerang(scope, targets, paths, user);
}
