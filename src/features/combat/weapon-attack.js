import { restoreWeaponHealth } from './weapon-life-steal.js';
import {
  selectWeaponMethod,
  invokeWeaponMethod,
  callWeaponPort,
  invokeWeaponEffect,
  assignWeaponField,
} from './weapon-calls.js';
import { readWeaponStat } from './weapon-stats.js';

function weaponName(weapon, scope, target) {
  return invokeWeaponMethod(scope, weapon, selectWeaponMethod(scope, weapon, '获取名称', target), [], target);
}

/** Ordered attack phases. Ports resolve live dependencies without importing the runtime. */
export function prepareWeaponAttack(weapon, buffs, ports, scope) {
  scope?.check();
  const sharpenedAttackBuff = buffs.find(
    (buff) => buff.type === callWeaponPort(scope, ports, 'getBuffType', ['磨刀石攻击加成']),
  );
  const sharpenedCooldownBuff = buffs.find(
    (buff) => buff.type === callWeaponPort(scope, ports, 'getBuffType', ['磨刀石冷却缩减']),
  );
  let sharpenedAttackBonus = 0;
  if (sharpenedAttackBuff) sharpenedAttackBonus = sharpenedAttackBuff.value;
  const attack = {
    damage: readWeaponStat(scope, weapon, 'getWeaponAttackPower', '攻击力') + sharpenedAttackBonus,
    effectiveDamage: 0,
    buffs,
    sharpenedAttackBuff,
    sharpenedCooldownBuff,
  };
  scope?.check();
  const talentCrit =
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRandom')) <
    (callWeaponPort(scope, ports, 'getPlayerAttributes').暴击率 || 0);
  scope?.check();
  if (talentCrit) {
    attack.damage *= 1.5;
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getLog'), [
      `${weaponName(weapon, scope)} 触发了天赋暴击！`,
      '成功',
    ]);
  }
  const critChanceBuff = buffs.find(
    (buff) => buff.type === callWeaponPort(scope, ports, 'getBuffType', ['暴击几率']),
  );
  const fusionCrit =
    critChanceBuff &&
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRandom')) < critChanceBuff.value;
  scope?.check();
  if (fusionCrit) {
    const critDamageBuff = buffs.find(
      (buff) => buff.type === callWeaponPort(scope, ports, 'getBuffType', ['暴击伤害倍率']),
    );
    attack.damage *= 1.5 + (critDamageBuff ? critDamageBuff.value : 0);
    scope?.check();
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getLog'), [
      `${weaponName(weapon, scope)} 打出了暴击！`,
      '成功',
    ]);
  }
  scope?.check();
  return attack;
}

function targetDamageMethod(target, ports, scope) {
  scope?.check(target);
  const hasSelector = ports?.getTargetDamage;
  scope?.check(target);
  return hasSelector
    ? callWeaponPort(scope, ports, 'getTargetDamage', [target], target)
    : selectWeaponMethod(scope, target, '受伤', target);
}

export function applyWeaponBaseHit(target, attack, caller, ports, scope) {
  scope?.check(target);
  const healthBefore = target.当前生命值;
  scope?.check(target);
  invokeWeaponMethod(
    scope,
    target,
    targetDamageMethod(target, ports, scope),
    [Math.round(attack.damage), caller],
    target,
  );
  const actualDamage = healthBefore - target.当前生命值;
  scope?.check(target);
  if (actualDamage > 0) attack.effectiveDamage += actualDamage;
  scope?.check(target);
}

export function applyWeaponLuckyHits(weapon, target, attack, ports, scope) {
  scope?.check(target);
  // Talent luck records nominal bonus damage; the fusion buff records actual health lost.
  // Both roll before checking whether the preceding hit killed the target.
  const lucky =
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRandom', [], target), [], target) <
      (callWeaponPort(scope, ports, 'getPlayerAttributes', [], target).幸运值 || 0) && target.当前生命值 > 0;
  scope?.check(target);
  if (lucky) {
    const bonusDamage = Math.round(attack.damage * 0.5);
    invokeWeaponMethod(
      scope,
      target,
      targetDamageMethod(target, ports, scope),
      [bonusDamage, '命运'],
      target,
    );
    attack.effectiveDamage += bonusDamage;
    invokeWeaponEffect(
      scope,
      callWeaponPort(scope, ports, 'getLog', [], target),
      [`命运眷顾！额外造成 ${bonusDamage} 点伤害！`, '成功'],
      target,
    );
  }
  const luckyStrikeBuff = attack.buffs.find(
    (buff) => buff.type === callWeaponPort(scope, ports, 'getBuffType', ['幸运一击'], target),
  );
  const strike =
    luckyStrikeBuff &&
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRandom', [], target), [], target) <
      luckyStrikeBuff.value &&
    target.当前生命值 > 0;
  scope?.check(target);
  if (strike) {
    const bonusDamage = Math.round(attack.damage * (1.2 - 1));
    const healthBefore = target.当前生命值;
    invokeWeaponMethod(
      scope,
      target,
      targetDamageMethod(target, ports, scope),
      [bonusDamage, '幸运一击'],
      target,
    );
    const actualDamage = healthBefore - target.当前生命值;
    scope?.check(target);
    if (actualDamage > 0) attack.effectiveDamage += actualDamage;
    invokeWeaponEffect(
      scope,
      callWeaponPort(scope, ports, 'getLog', [], target),
      [`${weaponName(weapon, scope, target)} 触发幸运一击！额外造成 ${bonusDamage} 伤害！`, '成功'],
      target,
    );
  }
  scope?.check(target);
}

export function recoverWeaponResources(weapon, attack, ports, scope) {
  scope?.check();
  const lifeStealBuff = attack.buffs.find(
    (buff) => buff.type === callWeaponPort(scope, ports, 'getBuffType', ['生命偷取']),
  );
  if (lifeStealBuff && attack.effectiveDamage > 0) {
    const amount = Math.ceil(attack.effectiveDamage * lifeStealBuff.value);
    scope?.check();
    restoreWeaponHealth(weapon, amount, ports, scope?.actor, scope);
  }
  const energyStealBuff = attack.buffs.find(
    (buff) => buff.type === callWeaponPort(scope, ports, 'getBuffType', ['攻击吸能']),
  );
  if (energyStealBuff && attack.effectiveDamage > 0) {
    const amount = Math.ceil(attack.effectiveDamage * energyStealBuff.value * 0.5);
    const attributes = callWeaponPort(scope, ports, 'getPlayerAttributes');
    assignWeaponField(
      scope,
      attributes,
      '当前能量值',
      Math.min(
        100,
        callWeaponPort(scope, ports, 'getPlayerAttributes').当前能量值 +
          (amount / callWeaponPort(scope, ports, 'getInitialEnergy')) * 100,
      ),
    );
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getLog'), [
      `${weaponName(weapon, scope)} 吸取了 ${amount.toFixed(0)} 点能量！`,
      '成功',
    ]);
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getShowHUD'));
  }
  scope?.check();
}

export function consumeSharpeningBuff(buffs, buff, scope) {
  scope?.check();
  if (buff) {
    let uses = buff.usesLeft;
    uses--;
    assignWeaponField(scope, buff, 'usesLeft', uses);
    const expired = buff.usesLeft <= 0;
    scope?.check();
    if (expired) {
      const index = buffs.indexOf(buff);
      scope?.check();
      if (index > -1) buffs.splice(index, 1);
    }
  }
  scope?.check();
}

export function rollWeaponRust(weapon, ports, scope) {
  const getIron = selectWeaponMethod(scope, ports, 'getIron');
  const getRandom = selectWeaponMethod(scope, ports, 'getRandom');
  const canRust = weapon.材质 === invokeWeaponEffect(scope, getIron) && !weapon.自定义数据.get('不可破坏');
  scope?.check();
  if (canRust) {
    if (invokeWeaponEffect(scope, invokeWeaponEffect(scope, getRandom)) < 0.05) {
      const corrosion = weapon.自定义数据.get('锈蚀度') || 0;
      const canIncrease = corrosion < readWeaponStat(scope, weapon, 'getWeaponAttackPower', '攻击力');
      scope?.check();
      if (canIncrease) {
        const data = weapon.自定义数据;
        const set = selectWeaponMethod(scope, data, 'set');
        const attack = readWeaponStat(scope, weapon, 'getWeaponAttackPower', '攻击力');
        invokeWeaponMethod(scope, data, set, [
          '锈蚀度',
          Math.round(10 * (corrosion + Math.pow(attack - corrosion, 1 / 3) / 8)) / 10,
        ]);
        return true;
      }
    }
  }
  scope?.check();
  return false;
}
