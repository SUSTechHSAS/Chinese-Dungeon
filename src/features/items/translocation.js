import { callItemWorkflowEffect, callItemWorkflowMethod } from './workflow-scope.js';
import { requestTargetedItem } from './targeted-request.js';
import { isWorkflowScrollMuted, refundConfiguredScrollEnergy } from './scroll-lifecycle.js';
import { inspectTranslocationDestination, exchangeTranslocationPositions } from './translocation-target.js';

function promptForTarget(scope, handleTarget) {
  'use strict';
  callItemWorkflowEffect(scope, scope.ports.effects.getNotify(scope.actor), [
    '请在地图上点击要交换位置的目标。',
    '信息',
    true,
  ]);
  scope.actor.itemTargetHandler = callItemWorkflowEffect(
    scope,
    scope.ports.effects.getTargetHandler(scope.actor),
    [scope, handleTarget],
  );
}

export function useTranslocationScroll(scope) {
  'use strict';
  scope.check();
  if (scope.ports.online) {
    if (scope.item.自定义数据.get('静默回合') > 0) {
      callItemWorkflowEffect(scope, scope.ports.effects.getNotify(scope.actor), [
        `${callItemWorkflowMethod(scope, scope.item, '获取名称')} 被浸湿了，暂时无法使用！`,
        '警告',
      ]);
      return 0;
    }
    promptForTarget(scope, requestTranslocation);
    return true;
  }
  // Refusals come before payment: v1535 spent the energy and then refused (bugfix audit
  // refuse-before-paying).
  if (scope.ports.world.survivalChallenge) {
    callItemWorkflowEffect(scope, scope.ports.effects.getNotify(scope.actor), [
      '强大的结界阻止了传送！',
      '错误',
    ]);
    return false;
  }
  if (isWorkflowScrollMuted(scope)) return 0;
  if (!callItemWorkflowMethod(scope, scope.item, '消耗能量')) return false;
  promptForTarget(scope, translocateToTarget);
  return true;
}

/** Request-only mode is captured when selection begins; it does not perform a local swap. */
function requestTranslocation(scope, gridX, gridY) {
  return requestTargetedItem(scope, 'useTranslocate', gridX, gridY);
}

function refundInvalidTarget(scope, message) {
  'use strict';
  refundConfiguredScrollEnergy(scope.actor, scope.item, scope.ports, () => scope.check());
  callItemWorkflowEffect(scope, scope.ports.effects.getHud(scope.actor));
  callItemWorkflowEffect(scope, scope.ports.effects.getNotify(scope.actor), [message, '错误']);
}

function finishTranslocation(scope) {
  'use strict';
  scope.check();
  scope.actor.itemTargetHandler = null;
  scope.actor.activeScrolls.delete(scope.item);
  callItemWorkflowEffect(scope, scope.ports.effects.getRefreshEquipment(scope.actor));
}

function reportTranslocationSuccess(scope, target) {
  'use strict';
  callItemWorkflowEffect(
    scope,
    scope.ports.effects.getNotify(scope.actor),
    [`与 ${target.名称 || target.类型} 交换了位置！`, '成功'],
    [target],
  );
  callItemWorkflowEffect(scope, scope.ports.effects.getRefreshInventory(scope.actor));
  callItemWorkflowEffect(scope, scope.ports.effects.getRefreshEquipment(scope.actor));
  callItemWorkflowEffect(scope, scope.ports.effects.getUpdateViewport(scope.actor));
}

export function translocateToTarget(scope, gridX, gridY) {
  'use strict';
  scope.check();
  if (
    !callItemWorkflowEffect(scope, scope.ports.effects.getLineOfSight(scope.actor), [
      scope.actor.position.x,
      scope.actor.position.y,
      gridX,
      gridY,
    ])
  ) {
    refundInvalidTarget(scope, '目标不在视线范围内！');
    finishTranslocation(scope);
    return;
  }
  const cell = scope.ports.world.dungeon[gridY]?.[gridX];
  const target =
    cell?.关联怪物 ||
    cell?.关联物品 ||
    scope.actor.activePets.find((pet) => pet?.是否已放置 && pet.x === gridX && pet.y === gridY);
  scope.check(target);
  if (target && target !== scope.actor.position && target.类型 !== '楼梯') {
    const position = {
      playerX: scope.actor.position.x,
      playerY: scope.actor.position.y,
      targetX: target.x,
      targetY: target.y,
    };
    scope.check(target);
    const destination = inspectTranslocationDestination(scope, target, position);
    // Multi-cell monsters cannot be swapped; the scroll is refunded once and the selection ends.
    if (destination.valid && !destination.retainSelection) {
      if (exchangeTranslocationPositions(scope, target, position) === false)
        refundInvalidTarget(scope, '无法交换：目标无法移动到你的位置！');
      else reportTranslocationSuccess(scope, target);
    } else refundInvalidTarget(scope, '无法交换：目标无法移动到你的位置！');
  } else refundInvalidTarget(scope, '无效的目标！');
  finishTranslocation(scope);
}
