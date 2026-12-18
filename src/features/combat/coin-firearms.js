import { countInventoryGold } from '../inventory/currency.js';
import {
  selectItemWorkflowEffect,
  callItemWorkflowEffect,
  callItemWorkflowSelectedMethod,
  selectItemWorkflowMethod,
} from '../items/workflow-scope.js';
import { readWeaponStat } from './weapon-stats.js';

/** These are separate policies: pistol range is a search budget, sniper penetration counts wall cells. */
export const coinFirearmRules = Object.freeze({
  pistolSearchSteps: 9999,
  pistolFreezeTurns: 2,
  sniperWallPenetrations: 2,
  sniperDurabilityCost: 1,
  sniperEffectColor: 'FFD700',
});

export function canAffordCoinFirearm(scope) {
  const total = countInventoryGold(
    scope.actor,
    () => scope.ports.types.gold,
    (target) => scope.check(target),
  );
  const cost = scope.item.自定义数据.get('金币消耗');
  scope.check();
  // Match the historical < comparison, including NaN and string stack arithmetic.
  return !(total < cost);
}

export function payCoinFirearm(scope) {
  return callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getDeductGold'), [
    scope.item.自定义数据.get('金币消耗'),
  ]);
}

export function applyCoinFirearmHit(scope, target) {
  scope.check(target);
  const method = selectItemWorkflowMethod(scope, target, '受伤');
  scope.check(target);
  return callItemWorkflowSelectedMethod(scope, target, method, [
    readWeaponStat(scope, scope.item, 'getWeaponAttackPower', '攻击力'),
    scope.item,
  ]);
}
