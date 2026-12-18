import {
  callEnchantmentEffect,
  callEnchantmentMethod,
  linkEnchantmentScope,
  createEnchantmentScope,
} from './workflow-scope.js';
import { getItemOwner } from '../items/ownership.js';
import {
  isEnchantmentMuted,
  refundMasterEnchantment,
  scheduleEnchantment,
  callOriginalEnchantmentMethod,
} from './workflow-actions.js';
export function showMasterEnchantmentInterface(scope, choices) {
  scope.check();
  scope.actor.attributes.允许移动++;
  return callEnchantmentEffect(scope, scope.ports.effects.getShowChoices(scope.actor), [scope, choices]);
}
export function useMasterEnchantment(scope) {
  if (isEnchantmentMuted(scope)) return 0;
  const 效果列表 = scope.item.自定义数据.get('附魔选项').map((opt) => ({
    效果函数: opt.效果函数名,
    效果名: opt.效果名,
  }));

  if (效果列表.length < 3) {
    callEnchantmentEffect(scope, scope.ports.effects.getNotify(scope.actor), [
      '附魔池不足，无法生成选项！',
      '错误',
    ]);
    return false;
  }
  if (!callEnchantmentMethod(scope, scope.item, '消耗能量', [])) return false;

  callEnchantmentMethod(scope, scope.item, '显示选择界面', [效果列表]);
  scope.actor.activeScrolls.delete(scope.item);
  return true;
}
export function closeMasterChoice(scope, overlay) {
  scope.check();
  callEnchantmentEffect(scope, scope.ports.effects.getRemove(scope.actor), [overlay]);
  scope.actor.attributes.允许移动--;
  scope.actor.attributes.允许移动 = Math.max(0, scope.actor.attributes.允许移动);
  refundMasterEnchantment(scope);
}
export function cancelTemporaryEnchantment(scope, temporaryScope, dialog) {
  temporaryScope.check();
  callEnchantmentEffect(scope, scope.ports.effects.getBeginClose(scope.actor), [dialog]);
  scheduleEnchantment(
    temporaryScope,
    () => {
      callEnchantmentEffect(scope, scope.ports.effects.getRemove(scope.actor), [dialog]);
      scope.actor.activeScrolls.delete(temporaryScope.item);
      refundMasterEnchantment(scope);
    },
    300,
  );
}
export function chooseMasterEnchantment(scope, effect, overlay) {
  scope.check();
  callEnchantmentEffect(scope, scope.ports.effects.getRemove(scope.actor), [overlay]);
  scope.actor.attributes.允许移动--;
  scope.actor.attributes.允许移动 = Math.max(0, scope.actor.attributes.允许移动);
  const Type = scope.ports.effects.getTemporaryType(scope.actor);
  scope.check();
  const temporary = Reflect.construct(Type, [{ 品质: 4, 已解锁: true }]);
  scope.check(temporary);
  callEnchantmentEffect(scope, scope.ports.effects.getLinkTemporary(scope.actor), [temporary, scope.item]);
  linkEnchantmentScope(scope, temporary);
  const temporaryScope = createEnchantmentScope(temporary, scope, getItemOwner(temporary));
  temporary.附魔效果 = temporary[effect.效果函数];
  temporary.当前附魔效果名 = effect.效果名;
  temporary.自定义数据.set('能量消耗', 0);
  temporaryScope.check();
  configureTemporaryDialog(scope, temporaryScope);
  configureTemporaryExecution(scope, temporaryScope);
  temporaryScope.check();
  callEnchantmentMethod(scope, temporary, '使用');
}
function configureTemporaryDialog(scope, temporaryScope) {
  const temporary = temporaryScope.item;
  const create = scope.ports.effects.getMethod(scope.actor, temporary, '创建附魔弹窗');
  scope.check(temporary);
  temporary.创建附魔弹窗 = () => {
    temporaryScope.check();
    const dialog = callOriginalEnchantmentMethod(scope, temporary, create, []);
    temporaryScope.check();
    callEnchantmentEffect(scope, scope.ports.effects.getConfigureTemporaryClose(scope.actor), [
      scope,
      temporaryScope,
      dialog,
    ]);
    temporaryScope.check();
    return dialog;
  };
}
function configureTemporaryExecution(scope, temporaryScope) {
  const temporary = temporaryScope.item;
  const execute = scope.ports.effects.getMethod(scope.actor, temporary, '执行附魔');
  scope.check(temporary);
  temporary.执行附魔 = (equipment, dialog, element) => {
    temporaryScope.check();
    scope.check(equipment);
    const success = callOriginalEnchantmentMethod(
      scope,
      temporary,
      execute,
      [equipment, dialog, element],
      [equipment],
    );
    temporaryScope.check();
    scope.check(equipment);
    if (success)
      callEnchantmentEffect(scope, scope.ports.effects.getDestroy(scope.actor), [scope.item.唯一标识, true]);
    else callEnchantmentEffect(scope, scope.ports.effects.getNotify(scope.actor), ['无法应用附魔', '错误']);
    // Legacy wrapper intentionally does not return the ordinary scroll's result.
  };
}
