import {
  prepareWeaponAttack,
  applyWeaponBaseHit,
  applyWeaponLuckyHits,
  recoverWeaponResources,
  consumeSharpeningBuff,
  rollWeaponRust,
} from './weapon-attack.js';
import {
  applyWeaponRustPoison,
  applyWeaponKnockback,
  applyWeaponElementalEffects,
} from './weapon-hit-effects.js';
import { settleWeaponUse } from './weapon-usage.js';
import { createObservedItemWorkflowScope } from '../items/workflow-scope.js';
import { weaponSettlementOptions } from './weapon-stats.js';
import {
  selectWeaponMethod,
  invokeWeaponMethod,
  callWeaponPort,
  invokeWeaponEffect,
} from './weapon-calls.js';

function canBeginWeaponUse(scope, targets) {
  const { item: weapon, ports } = scope;
  scope.check();
  const empty = weapon.堆叠数量 <= 0;
  scope.check();
  const unavailable = empty || weapon.自定义数据.get('冷却剩余') > 0;
  scope.check();
  if (unavailable) return false;
  const muted = weapon.自定义数据.get('静默回合') > 0;
  scope.check();
  if (muted) {
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), [
      `${invokeWeaponMethod(scope, weapon, selectWeaponMethod(scope, weapon, '获取名称'), [])} 被浸湿了，暂时无法使用！(剩余 ${weapon.自定义数据.get('静默回合')} 回合)`,
      '警告',
    ]);
    return false;
  }
  return !!targets;
}

function hitWeaponTargets(scope, targets, buffs, attack, caller) {
  const { item: weapon, ports } = scope;
  targets.forEach((target) => {
    scope.observe(target);
    const alive = target.当前生命值 > 0;
    scope.check(target);
    if (alive) {
      applyWeaponBaseHit(target, attack, caller, ports, scope);
      applyWeaponRustPoison(weapon, target, ports, scope);
      applyWeaponLuckyHits(weapon, target, attack, ports, scope);
      applyWeaponKnockback(weapon, target, buffs, ports, scope);
      applyWeaponElementalEffects(weapon, target, buffs, ports, scope);
    }
    scope.check();
  });
  scope.check();
}

function notifyWeaponDamage(scope, targets, effectiveDamage) {
  const { item: weapon, ports } = scope;
  if (effectiveDamage > 0) {
    if (targets.length > 1) {
      invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), [
        `${weapon.名称} 对 ${targets.length} 个目标造成共 ${effectiveDamage.toFixed(1)} 点伤害！`,
        '成功',
      ]);
    } else {
      invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), [
        `${weapon.名称} 造成 ${effectiveDamage.toFixed(1)} 点伤害！`,
        '成功',
      ]);
    }
  }
  scope.check();
}

function finishWeaponUse(scope, targets, paths) {
  const { item: weapon, ports } = scope;
  scope.check();
  // An override still receives exactly the legacy argument list, not an extra execution scope.
  invokeWeaponMethod(scope, weapon, selectWeaponMethod(scope, weapon, '触发通用附魔'), [targets]);
  scope.check();
  if (rollWeaponRust(weapon, ports, scope)) {
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRefreshInventory'));
  }
  scope.check();
  if (paths) {
    paths.forEach((path) => {
      scope.check();
      invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getCellEffect'), [path]);
      scope.check();
    });
  }
  invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRefreshEquipment'));
  scope.check();
}

/** One owned execution lifetime; target phases, resource recovery and settlement stay ordered. */
export function useWeapon(scope, targets, paths, caller) {
  'use strict';
  scope = createObservedItemWorkflowScope(scope);
  const { item: weapon, actor, ports } = scope;
  if (!canBeginWeaponUse(scope, targets)) return 0;
  const buffs = weapon.自定义数据.get('fusedBuffs') || [];
  scope.check();
  const attack = prepareWeaponAttack(weapon, buffs, ports, scope);
  hitWeaponTargets(scope, targets, buffs, attack, caller);
  scope.check();
  recoverWeaponResources(weapon, attack, ports, scope);
  scope.check();
  consumeSharpeningBuff(buffs, attack.sharpenedAttackBuff, scope);
  consumeSharpeningBuff(buffs, attack.sharpenedCooldownBuff, scope);
  const data = weapon.自定义数据;
  invokeWeaponMethod(scope, data, selectWeaponMethod(scope, data, 'set'), ['fusedBuffs', buffs]);
  settleWeaponUse(
    weapon,
    ports.getDestroyItem,
    ports.getNotify,
    actor,
    weaponSettlementOptions(scope, weapon, { check: () => scope.check() }),
  );
  const effectiveDamage = attack.effectiveDamage;
  notifyWeaponDamage(scope, targets, effectiveDamage);
  finishWeaponUse(scope, targets, paths);
  return effectiveDamage;
}
