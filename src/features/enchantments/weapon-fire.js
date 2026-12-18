import { chainOnlyEnchantments, triggerHitEnchantments } from './on-hit.js';
import { getWeaponStatusType } from '../combat/weapon-domain.js';
import { callWeaponPort, invokeWeaponEffect, constructWeaponStatus } from '../combat/weapon-calls.js';
import { createObservedItemWorkflowScope } from '../items/workflow-scope.js';

function selectFireStatus(scope, target) {
  scope.check(target);
  const Status = getWeaponStatusType(scope.item, scope);
  scope.check(target);
  return Status;
}

function burnLivingTargets(scope, targets, level) {
  targets.forEach((target) => {
    scope.observe(target);
    const alive = target.当前生命值 > 0;
    scope.check(target);
    if (alive) {
      const Status = selectFireStatus(scope, target);
      constructWeaponStatus(scope, Status, ['火焰', '#CC5500', '火', level, null, null, target], target);
    }
    scope.check(target);
  });
  scope.check();
}

function chainTargets(scope, targets) {
  triggerHitEnchantments(scope.item, targets, chainOnlyEnchantments, scope.ports, scope);
}

/** Arrow fire deliberately retains its original OR predicate, including dead/non-blood targets. */
export function triggerArrowEnchantments(scope, targets) {
  scope = createObservedItemWorkflowScope(scope);
  scope.check();
  const enchantment = scope.item.自定义数据.get('附魔')?.find((item) => item.种类 === '火焰附魔');
  const enabled = enchantment?.等级;
  scope.check();
  if (enabled) {
    if (callWeaponPort(scope, scope.ports, 'isFireSuppressed')) {
      invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, 'getNotify'), [
        '严寒削弱了你的火焰附魔！',
        '警告',
      ]);
    } else {
      targets.forEach((target) => {
        scope.observe(target);
        const burn =
          (target.当前生命值 > 0 &&
            callWeaponPort(scope, scope.ports, 'getDungeon', [], target)[target.y]?.[target.x]?.环境 !==
              callWeaponPort(scope, scope.ports, 'getEnvironmentType', ['水'], target)) ||
          callWeaponPort(scope, scope.ports, 'getDungeon', [], target)[target.y]?.[target.x]?.环境 !==
            callWeaponPort(scope, scope.ports, 'getEnvironmentType', ['血水'], target);
        scope.check(target);
        if (burn) {
          const Status = selectFireStatus(scope, target);
          constructWeaponStatus(
            scope,
            Status,
            ['火焰', '#CC5500', '火', enchantment.等级, null, null, target],
            target,
          );
        }
        scope.check(target);
      });
    }
  }
  chainTargets(scope, targets);
}

/** Whip fire re-reads the enchantment list and ignores weather/water, unlike arrow and base fire. */
export function triggerWhipEnchantments(scope, targets) {
  scope = createObservedItemWorkflowScope(scope);
  scope.check();
  const enabled = scope.item.自定义数据.get('附魔')?.find((item) => item.种类 === '火焰附魔')?.等级;
  scope.check();
  if (enabled) {
    const level = scope.item.自定义数据.get('附魔').find((item) => item.种类 === '火焰附魔').等级;
    scope.check();
    burnLivingTargets(scope, targets, level);
  }
  chainTargets(scope, targets);
}

/** This is the flamethrower's inline tail, not an override of the inherited enchantment method. */
export function triggerFlamethrowerEnchantments(scope, targets) {
  scope = createObservedItemWorkflowScope(scope);
  scope.check();
  const level = (scope.item.自定义数据.get('附魔')?.find((item) => item.种类 === '火焰附魔')?.等级 || 0) + 2;
  scope.check();
  burnLivingTargets(scope, targets, level);
  chainTargets(scope, targets);
}
