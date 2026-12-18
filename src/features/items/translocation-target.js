import { callItemWorkflowEffect, callItemWorkflowMethod } from './workflow-scope.js';

// Check after both assignment-target and RHS getters, without selecting either a second time.
function checkedTargetValue(value, scope, target) {
  scope.check(target);
  return value;
}

export function isTranslocationType(scope, target, name) {
  'use strict';
  const Type = scope.ports.types[name];
  scope.check(target);
  const matches = target instanceof Type;
  scope.check(target);
  return matches;
}

/** Monster legality and general placement are deliberately different policies. */
export function inspectTranslocationDestination(scope, target, position) {
  'use strict';
  let valid = false;
  if (isTranslocationType(scope, target, 'monster')) {
    valid = callItemWorkflowMethod(scope, target, '位置合法', [position.playerX, position.playerY]);
    if (
      isTranslocationType(scope, target, 'giant') ||
      isTranslocationType(scope, target, 'giantPart') ||
      isTranslocationType(scope, target, 'centipede') ||
      isTranslocationType(scope, target, 'centipedePart')
    )
      return { valid, retainSelection: true };
  } else {
    valid = callItemWorkflowEffect(
      scope,
      scope.ports.effects.getPositionAvailable(scope.actor),
      [position.playerX, position.playerY, false],
      [target],
    );
  }
  return { valid, retainSelection: false };
}

function detachTranslocationTarget(scope, target, position) {
  'use strict';
  if (isTranslocationType(scope, target, 'monster')) {
    callItemWorkflowMethod(scope, target, '恢复背景类型');
  } else if (isTranslocationType(scope, target, 'item')) {
    if (scope.ports.world.dungeon[position.targetY][position.targetX].关联物品 === target) {
      scope.check(target);
      scope.ports.world.dungeon[position.targetY][position.targetX].关联物品 = checkedTargetValue(
        null,
        scope,
        target,
      );
      scope.check(target);
      scope.ports.world.dungeon[position.targetY][position.targetX].类型 = checkedTargetValue(
        null,
        scope,
        target,
      );
    }
  }
}

function attachTranslocationTarget(scope, target, position) {
  'use strict';
  if (isTranslocationType(scope, target, 'monster')) {
    callItemWorkflowMethod(scope, target, '保存新位置类型', [position.playerX, position.playerY]);
    scope.ports.world.dungeon[position.playerY][position.playerX].类型 = checkedTargetValue(
      scope.ports.world.cellTypes.怪物,
      scope,
      target,
    );
    scope.check(target);
    scope.ports.world.dungeon[position.playerY][position.playerX].关联怪物 = checkedTargetValue(
      target,
      scope,
      target,
    );
  } else if (isTranslocationType(scope, target, 'item')) {
    scope.ports.world.dungeon[position.playerY][position.playerX].类型 = checkedTargetValue(
      scope.ports.world.cellTypes.物品,
      scope,
      target,
    );
    scope.check(target);
    scope.ports.world.dungeon[position.playerY][position.playerX].关联物品 = checkedTargetValue(
      target,
      scope,
      target,
    );
  }
}

/** Occupancy belongs to the shared world; only the selected actor is moved or landed. */
export function exchangeTranslocationPositions(scope, target, position) {
  'use strict';
  scope.check(target);
  const managed = scope.ports.relocateManagedTarget?.(target, position, () => scope.check(target));
  scope.check(target);
  if (managed !== undefined) {
    if (!managed) return false;
    scope.actor.position.x = checkedTargetValue(position.targetX, scope, target);
    scope.actor.position.y = checkedTargetValue(position.targetY, scope, target);
    callItemWorkflowEffect(
      scope,
      scope.ports.effects.getLanding(scope.actor),
      [position.playerX, position.playerY, scope.actor.position.x, scope.actor.position.y],
      [target],
    );
    return true;
  }
  detachTranslocationTarget(scope, target, position);
  scope.check(target);
  scope.actor.position.x = checkedTargetValue(position.targetX, scope, target);
  scope.actor.position.y = checkedTargetValue(position.targetY, scope, target);
  callItemWorkflowEffect(
    scope,
    scope.ports.effects.getLanding(scope.actor),
    [position.playerX, position.playerY, scope.actor.position.x, scope.actor.position.y],
    [target],
  );
  target.x = checkedTargetValue(position.playerX, scope, target);
  scope.check(target);
  target.y = checkedTargetValue(position.playerY, scope, target);
  scope.check(target);
  attachTranslocationTarget(scope, target, position);
  scope.check(target);
}
