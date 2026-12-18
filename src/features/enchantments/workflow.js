import { applyEnchantment } from './application.js';
import { callEnchantmentEffect, callEnchantmentMethod } from './workflow-scope.js';
import {
  isEnchantmentMuted,
  scheduleEnchantment,
  callOriginalEnchantmentMethod,
} from './workflow-actions.js';
export function useEnchantmentScroll(scope) {
  if (isEnchantmentMuted(scope)) return 0;
  callEnchantmentMethod(scope, scope.item, '显示附魔界面');
  return true;
}
export function showEnchantmentInterface(scope) {
  scope.check();

  scope.actor.attributes.允许移动 += 1;
  const 弹窗 = callEnchantmentMethod(scope, scope.item, '创建附魔弹窗', []);
  callEnchantmentEffect(scope, scope.ports.effects.getRefreshEquipment(scope.actor), []);
  callEnchantmentMethod(scope, scope.item, '添加装备到弹窗', [弹窗]);
  callEnchantmentMethod(scope, scope.item, '添加确认按钮', [弹窗]);
}
export function executeEnchantment(scope, 装备, 弹窗, 元素) {
  scope.check(装备);
  const effect = scope.ports.effects.getMethod(scope.actor, scope.item, '附魔效果');
  scope.check(装备);
  const 成功 = callOriginalEnchantmentMethod(scope, scope.item, effect, [装备], [装备]);
  scope.check(装备);

  if (成功) {
    callEnchantmentEffect(scope, scope.ports.effects.getMarkSuccess(scope.actor), [scope, 元素]);

    callEnchantmentMethod(scope, scope.item, '播放附魔特效', [装备, 弹窗, 元素]);
    scope.check(装备);
    scope.item.可用次数--;
    if (scope.item.可用次数 <= 0) {
      callEnchantmentEffect(scope, scope.ports.effects.getDestroy(scope.actor), [scope.item.唯一标识, true]);
    }
    callEnchantmentEffect(scope, scope.ports.effects.getNotify(scope.actor), [
      '附魔成功！装备绽放出神秘光芒',
      '成功',
    ]);
    callEnchantmentEffect(scope, scope.ports.effects.getBeginClose(scope.actor), [弹窗]);
    scope.actor.activeScrolls.delete(scope.item);
    callEnchantmentEffect(scope, scope.ports.effects.getRefreshEquipment(scope.actor), []);

    scheduleEnchantment(
      scope,
      () => {
        scope.check();

        callEnchantmentEffect(scope, scope.ports.effects.getRemove(scope.actor), [弹窗]);
        scope.actor.attributes.允许移动--;
        scope.actor.attributes.允许移动 = Math.max(0, scope.actor.attributes.允许移动);
      },
      2000,
    );
    return true;
  } else {
    callEnchantmentEffect(scope, scope.ports.effects.getNotify(scope.actor), ['无法应用附魔！', '错误']);
    return false;
  }
}
export function closeEquipmentEnchantment(scope, dialog) {
  scope.check();
  callEnchantmentEffect(scope, scope.ports.effects.getBeginClose(scope.actor), [dialog]);
  scheduleEnchantment(
    scope,
    () => {
      scope.actor.attributes.允许移动--;
      scope.actor.attributes.允许移动 = Math.max(0, scope.actor.attributes.允许移动);
      callEnchantmentEffect(scope, scope.ports.effects.getRemove(scope.actor), [dialog]);
      scope.actor.activeScrolls.delete(scope.item);
      callEnchantmentEffect(scope, scope.ports.effects.getRefreshEquipment(scope.actor));
    },
    300,
  );
}
export function applyWorkflowEnchantment(scope, equipment, kind, allowedTypes) {
  scope.check(equipment);
  const check = () => scope.check(equipment);
  const result = applyEnchantment(
    scope.item,
    equipment,
    kind,
    allowedTypes,
    () => callEnchantmentEffect(scope, scope.ports.effects.getNotify(scope.actor), ['能量不足！', '错误']),
    { check, consume: () => callEnchantmentMethod(scope, scope.item, '消耗能量', [], [equipment]) },
  );
  check();
  return result;
}
