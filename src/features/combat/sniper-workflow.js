import { selectItemWorkflowEffect, callItemWorkflowEffect } from '../items/workflow-scope.js';
import { requestTargetedItem } from '../items/targeted-request.js';
import { canAffordCoinFirearm } from './coin-firearms.js';
import { fireSniperAtTarget, finishSniperTargeting } from './sniper-shot.js';

function requestSniper(scope, gridX, gridY) {
  return requestTargetedItem(scope, 'useSniper', gridX, gridY);
}

function stopOrCancelSniper(scope) {
  'use strict';
  if (scope.item.自定义数据.get('冷却剩余') > 0) {
    callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getNotify'), ['枪械正在冷却！', '错误']);
    return true;
  }
  const pending = scope.actor.itemTargetHandler;
  scope.check();
  if (pending) {
    if (scope.ports.cancelTargeting) scope.ports.cancelTargeting();
    else finishSniperTargeting(scope);
    callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getNotify'), ['取消了狙击模式。', '信息']);
    return true;
  }
  return false;
}

/** Offline activation checks funds but spends only on a live target. Online activation only sends intent. */
export function useSniper(scope, user) {
  'use strict';
  scope.check();
  const online = scope.ports.online;
  scope.check();
  if (!online && user instanceof scope.ports.types.pet) return;
  if (scope.ports.canBeginUse && !scope.ports.canBeginUse(user)) return false;
  if (stopOrCancelSniper(scope)) return true;
  if (!online && !canAffordCoinFirearm(scope)) {
    callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getNotify'), ['金币不足！', '错误']);
    return true;
  }
  callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getNotify'), [
    online ? '狙击模式开启：请点击一个目标。' : '狙击模式开启：请点击一个目标怪物。',
    '信息',
    true,
  ]);
  scope.actor.itemTargetHandler = callItemWorkflowEffect(
    scope,
    selectItemWorkflowEffect(scope, 'getTargetHandler'),
    [scope, online ? requestSniper : fireSniperAtTarget],
  );
  return true;
}
