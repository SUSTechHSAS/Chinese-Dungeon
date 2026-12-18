import {
  selectWeaponMethod,
  invokeWeaponMethod,
  callWeaponPort,
  invokeWeaponEffect,
  constructWeaponStatus,
} from '../combat/weapon-calls.js';
import { createObservedItemWorkflowScope } from '../items/workflow-scope.js';

/** Ordered, opt-in hit effects; the level-list schema stays separate from fusion buffs. */
export function triggerHitEnchantments(weapon, targets, effects, ports, scope) {
  if (scope) scope = createObservedItemWorkflowScope(scope);
  scope?.check();
  for (const effect of effects) {
    // Re-read between effects: a prior effect may change the live enchantment list.
    const enchantment = weapon.自定义数据.get('附魔')?.find((item) => item.种类 === effect.id);
    scope?.check();
    const args = [weapon, targets, enchantment, ports];
    if (scope) args.push(scope);
    invokeWeaponMethod(scope, effect, selectWeaponMethod(scope, effect, 'apply'), args);
  }
  scope?.check();
}

export const fireHitEnchantment = Object.freeze({
  id: '火焰附魔',
  apply(weapon, targets, enchantment, ports, scope) {
    const enabled = enchantment?.等级;
    scope?.check();
    if (!enabled) return;
    if (callWeaponPort(scope, ports, 'isFireSuppressed')) {
      invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), [
        '严寒削弱了你的火焰附魔！',
        '警告',
      ]);
    } else {
      targets.forEach((target) => {
        scope?.observe?.(target);
        scope?.check(target);
        const alive = target.当前生命值 > 0;
        scope?.check(target);
        if (alive && callWeaponPort(scope, ports, 'canBurn', [target], target)) {
          // Resolve the constructor before evaluating a possibly user-defined level getter.
          constructWeaponStatus(
            scope,
            callWeaponPort(scope, ports, 'getStatusType', [], target),
            ['火焰', '#CC5500', '火', enchantment.等级, null, null, target],
            target,
          );
        }
        scope?.check(target);
      });
    }
    scope?.check();
  },
});

export const chainHitEnchantment = Object.freeze({
  id: '连锁附魔',
  apply(weapon, targets, enchantment, _ports, scope) {
    scope?.check();
    if (!enchantment) return;
    const distance = enchantment.等级;
    scope?.check();
    targets.forEach((target) => {
      scope?.observe?.(target);
      scope?.check(target);
      const alive = target.当前生命值 > 0;
      scope?.check(target);
      if (alive) {
        // Preserve override arguments; this boundary does not certify its downstream world search.
        invokeWeaponMethod(
          scope,
          weapon,
          selectWeaponMethod(scope, weapon, '触发连锁', target),
          [target, distance, targets],
          target,
        );
      }
      scope?.check(target);
    });
    scope?.check();
  },
});

export const standardHitEnchantments = Object.freeze([fireHitEnchantment, chainHitEnchantment]);
export const chainOnlyEnchantments = Object.freeze([chainHitEnchantment]);
