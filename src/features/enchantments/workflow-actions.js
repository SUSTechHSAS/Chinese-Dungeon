import { refundConfiguredScrollEnergy } from '../items/scroll-lifecycle.js';
import { callEnchantmentEffect } from './workflow-scope.js';
export { isWorkflowScrollMuted as isEnchantmentMuted } from '../items/scroll-lifecycle.js';
export function scheduleEnchantment(scope, callback, delay) {
  scope.check();
  const schedule = scope.ports.effects.getSchedule(scope.actor);
  return callEnchantmentEffect(scope, schedule, [
    () => {
      scope.check();
      const result = callback();
      scope.check();
      return result;
    },
    delay,
  ]);
}
// These callbacks used an explicit .call in the original, including its replaceable property.
export function callOriginalEnchantmentMethod(scope, receiver, fn, args, targets = []) {
  scope.check(receiver);
  for (const target of targets) scope.check(target);
  const call = fn.call;
  scope.check(receiver);
  for (const target of targets) scope.check(target);
  const result = Reflect.apply(call, fn, [receiver, ...args]);
  scope.check(receiver);
  for (const target of targets) scope.check(target);
  return result;
}
export function refundMasterEnchantment(scope) {
  refundConfiguredScrollEnergy(scope.actor, scope.item, scope.ports, () => scope.check());
  callEnchantmentEffect(scope, scope.ports.effects.getHud(scope.actor), []);
}
