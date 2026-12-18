import { selectItemWorkflowEffect, callItemWorkflowEffect } from '../items/workflow-scope.js';
import { coinFirearmRules, payCoinFirearm, applyCoinFirearmHit } from './coin-firearms.js';
import { settleWeaponUse } from './weapon-usage.js';
import { weaponSettlementOptions } from './weapon-stats.js';
import { canWeaponAttackTarget } from './weapon-calls.js';

export function finishSniperTargeting(scope) {
  'use strict';
  if (scope.ports.finishTargeting) scope.ports.finishTargeting();
  else scope.actor.itemTargetHandler = null;
}

function lineTo(scope, target) {
  return callItemWorkflowEffect(
    scope,
    selectItemWorkflowEffect(scope, 'getLineCells', [target]),
    [scope.actor.position.x, scope.actor.position.y, target.x, target.y],
    [target],
  );
}

function showSniperPath(scope, path) {
  callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getCellEffect'), [
    path.slice(1),
    coinFirearmRules.sniperEffectColor,
  ]);
}

/** A third wall stops after payment and prior hits; the caller still settles the fired shot. */
function traverseSniperPath(scope, path, selectedTarget, hits) {
  let penetratedWalls = 0;
  for (const node of path) {
    const cell = scope.ports.world.dungeon[node.y]?.[node.x];
    scope.check(selectedTarget);
    if (!cell) continue;
    if (cell.背景类型 === scope.ports.world.cellTypes.墙壁) {
      if (++penetratedWalls > coinFirearmRules.sniperWallPenetrations) {
        callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getNotify'), [
          '墙壁太厚，子弹被阻挡！',
          '错误',
        ]);
        scope.check(selectedTarget);
        const blockedPath = lineTo(scope, node);
        scope.check(selectedTarget);
        showSniperPath(scope, blockedPath);
        return false;
      }
    } else if (cell.关联怪物) {
      // Retain the second live read and optional receiver in the original cell.关联怪物?.受伤(...).
      const target = cell.关联怪物;
      if (
        target != null &&
        !hits.has(target) &&
        (!scope.ports.canAttackTarget || canWeaponAttackTarget(scope, target))
      ) {
        hits.add(target);
        applyCoinFirearmHit(scope, target);
      }
      scope.check(selectedTarget);
    }
  }
  scope.check(selectedTarget);
  return true;
}

function settleSniperShot(scope) {
  settleWeaponUse(
    scope.item,
    () => selectItemWorkflowEffect(scope, 'getDestroyItem'),
    undefined,
    scope.actor,
    weaponSettlementOptions(scope, scope.item, {
      durabilityCost: coinFirearmRules.sniperDurabilityCost,
      check: () => scope.check(),
    }),
  );
  callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getRefreshEquipment'));
}

export function fireSniperAtTarget(scope, gridX, gridY) {
  'use strict';
  scope.check();
  const cell = scope.ports.world.dungeon[gridY]?.[gridX];
  const target = cell?.关联怪物;
  scope.check(target);
  if (target && target.状态 === scope.ports.world.monsterStates.活跃) {
    scope.check(target);
    if (payCoinFirearm(scope)) {
      scope.check(target);
      const path = lineTo(scope, target);
      scope.check(target);
      const hits = new Set();
      if (!traverseSniperPath(scope, path, target, hits)) {
        settleSniperShot(scope);
        finishSniperTargeting(scope);
        return false;
      }
      showSniperPath(scope, path);
      // The path normally ends on the target; only hit it here if the path missed it.
      if (!hits.has(target) && (!scope.ports.canAttackTarget || canWeaponAttackTarget(scope, target)))
        applyCoinFirearmHit(scope, target);
      callItemWorkflowEffect(
        scope,
        selectItemWorkflowEffect(scope, 'getNotify', [target]),
        [`击中 ${target.类型}！`, '成功'],
        [target],
      );
      settleSniperShot(scope);
    } else
      callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getNotify'), [
        '金币不足，射击取消！',
        '错误',
      ]);
  } else
    callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getNotify'), ['未击中有效目标。', '警告']);
  scope.check();
  finishSniperTargeting(scope);
}
