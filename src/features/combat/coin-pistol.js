import {
  selectItemWorkflowEffect,
  callItemWorkflowEffect,
  callItemWorkflowMethod,
  callItemWorkflowSelectedMethod,
} from '../items/workflow-scope.js';
import { canAffordCoinFirearm, payCoinFirearm, coinFirearmRules } from './coin-firearms.js';
import { canWeaponAttackTarget } from './weapon-calls.js';

// Original tie order is up, down, left, right. It is not the pathfinder's neighbor order.
const directions = Object.freeze(
  [
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
  ].map(Object.freeze),
);

function searchPistolDirection(scope, direction, nearest) {
  let x = scope.actor.position.x + direction.dx;
  let y = scope.actor.position.y + direction.dy;
  for (let i = 0; i < coinFirearmRules.pistolSearchSteps; i++) {
    if (
      !callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getCanStep'), [
        x - direction.dx,
        y - direction.dy,
        x,
        y,
      ])
    )
      break;
    const cell = scope.ports.world.dungeon[y]?.[x];
    if (
      cell?.关联怪物 &&
      cell.类型 === scope.ports.world.cellTypes.怪物 &&
      cell.关联怪物?.状态 === scope.ports.world.monsterStates.活跃 &&
      (!scope.ports.canAttackTarget || canWeaponAttackTarget(scope, cell.关联怪物))
    ) {
      const distance = Math.abs(x - scope.actor.position.x) + Math.abs(y - scope.actor.position.y);
      scope.check();
      if (distance < nearest.distance) {
        const target = cell.关联怪物;
        scope.check(target);
        const path = callItemWorkflowEffect(
          scope,
          selectItemWorkflowEffect(scope, 'getStraightPath', [target]),
          [scope.actor.position.x, scope.actor.position.y, x, y],
          [target],
        );
        nearest.result = { 怪物: target, 路径: path };
        nearest.distance = distance;
      }
      break;
    }
    scope.check();
    x += direction.dx;
    y += direction.dy;
  }
}

export function findCoinPistolTarget(scope) {
  scope.check();
  if (
    scope.ports.world.dungeon[scope.actor.position.y][scope.actor.position.x].类型 ===
      scope.ports.world.cellTypes.怪物 &&
    (!scope.ports.canAttackTarget ||
      canWeaponAttackTarget(
        scope,
        scope.ports.world.dungeon[scope.actor.position.y][scope.actor.position.x].关联怪物,
      ))
  ) {
    const target = scope.ports.world.dungeon[scope.actor.position.y][scope.actor.position.x].关联怪物;
    scope.check(target);
    const result = { 怪物: target, 路径: [{ x: scope.actor.position.x, y: scope.actor.position.y }] };
    scope.check(target);
    return result;
  }
  const nearest = { result: null, distance: Infinity };
  directions.forEach((direction) => searchPistolDirection(scope, direction, nearest));
  scope.check(nearest.result?.怪物);
  return nearest.result;
}

export function useCoinPistol(scope, user, getBaseUse) {
  'use strict';
  scope.check();
  if (user instanceof scope.ports.types.pet) return false;
  if (scope.ports.canBeginUse && !scope.ports.canBeginUse()) return false;
  if (!canAffordCoinFirearm(scope)) {
    callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getNotify'), ['金币不足！', '错误']);
    return false;
  }
  const attack = callItemWorkflowMethod(scope, scope.item, '寻找直线目标');
  if (!attack) return false;
  if (!payCoinFirearm(scope)) return false;
  // Preserve the dynamically selected super method, missing caller argument and ignored base return.
  const baseUse = getBaseUse();
  scope.check();
  const target = attack.怪物;
  if (scope.ports.invokeBaseUse) scope.ports.invokeBaseUse(baseUse, target);
  else callItemWorkflowSelectedMethod(scope, scope.item, baseUse, [[target]], [target]);
  callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getRefreshInventory'));
  const frozenTarget = attack.怪物;
  scope.check(frozenTarget);
  frozenTarget.受伤冻结回合剩余 = coinFirearmRules.pistolFreezeTurns;
  scope.check(frozenTarget);
  callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getCellEffect'), [attack.路径]);
  return true;
}
