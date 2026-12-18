import {
  selectWeaponMethod,
  invokeWeaponMethod,
  callWeaponPort,
  invokeWeaponEffect,
  constructWeaponStatus,
  assignWeaponField,
} from './weapon-calls.js';

function weaponName(weapon, target, scope) {
  return invokeWeaponMethod(scope, weapon, selectWeaponMethod(scope, weapon, '获取名称', target), [], target);
}

/** Per-target effects are ordered explicitly by the attack caller, not a generic effect engine. */
export function applyWeaponRustPoison(weapon, target, ports, scope) {
  scope?.check(target);
  const corrosion = weapon.自定义数据.get('锈蚀度') || 0;
  const rusty = weapon.材质 === callWeaponPort(scope, ports, 'getIron', [], target) && corrosion > 0;
  scope?.check(target);
  if (rusty) {
    const alive = target.当前生命值 > 0;
    scope?.check(target);
    if (alive) {
      constructWeaponStatus(
        scope,
        callWeaponPort(scope, ports, 'getStatusType', [], target),
        [
          '中毒',
          callWeaponPort(scope, ports, 'getEffectColor', ['中毒'], target),
          '☠️',
          3,
          null,
          null,
          target,
          Math.ceil(corrosion / 2),
        ],
        target,
      );
      invokeWeaponEffect(
        scope,
        callWeaponPort(scope, ports, 'getLog', [], target),
        [`${weaponName(weapon, target, scope)} 的锈迹使 ${target.类型} 中毒了！`, '警告'],
        target,
      );
    }
  }
  scope?.check(target);
}

function knockbackMethod(target, name, ports, scope) {
  scope?.check(target);
  const hasSelector = ports.getKnockbackMethod;
  scope?.check(target);
  return hasSelector
    ? callWeaponPort(scope, ports, 'getKnockbackMethod', [target, name], target)
    : selectWeaponMethod(scope, target, name, target);
}

export function applyWeaponKnockback(weapon, target, buffs, ports, scope) {
  scope?.check(target);
  const buff = buffs.find(
    (entry) => entry.type === callWeaponPort(scope, ports, 'getBuffType', ['击退几率'], target),
  );
  const triggered =
    buff &&
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRandom', [], target), [], target) <
      buff.value &&
    target.当前生命值 > 0;
  scope?.check(target);
  if (triggered) {
    const dx = target.x - callWeaponPort(scope, ports, 'getPlayer', [], target).x;
    scope?.check(target);
    const dy = target.y - callWeaponPort(scope, ports, 'getPlayer', [], target).y;
    scope?.check(target);
    let directionX = 0,
      directionY = 0;
    if (Math.abs(dx) > Math.abs(dy)) directionX = Math.sign(dx);
    else if (Math.abs(dy) > Math.abs(dx)) directionY = Math.sign(dy);
    else if (dx !== 0) directionX = Math.sign(dx);
    else if (dy !== 0) directionY = Math.sign(dy);
    if (directionX !== 0 || directionY !== 0) {
      const destination = invokeWeaponMethod(
        scope,
        target,
        knockbackMethod(target, '计算最大甩飞位置', ports, scope),
        [target.x, target.y, directionX, directionY, 1],
        target,
      );
      const x = destination.x;
      scope?.check(target);
      const y = destination.y;
      scope?.check(target);
      const moved = x !== target.x || y !== target.y;
      scope?.check(target);
      if (moved) {
        invokeWeaponMethod(scope, target, knockbackMethod(target, '恢复背景类型', ports, scope), [], target);
        assignWeaponField(scope, target, 'x', x, target);
        assignWeaponField(scope, target, 'y', y, target);
        invokeWeaponMethod(
          scope,
          target,
          knockbackMethod(target, '保存新位置类型', ports, scope),
          [x, y],
          target,
        );
        assignWeaponField(
          scope,
          callWeaponPort(scope, ports, 'getCell', [x, y], target),
          '类型',
          callWeaponPort(scope, ports, 'getMonsterCellType', [], target),
          target,
        );
        assignWeaponField(
          scope,
          callWeaponPort(scope, ports, 'getCell', [x, y], target),
          '关联怪物',
          target,
          target,
        );
        invokeWeaponMethod(scope, target, knockbackMethod(target, '处理地形效果', ports, scope), [], target);
        invokeWeaponMethod(scope, target, knockbackMethod(target, '绘制血条', ports, scope), [], target);
        invokeWeaponEffect(
          scope,
          callWeaponPort(scope, ports, 'getLog', [], target),
          [`${weaponName(weapon, target, scope)} 将 ${target.类型} 击退了！`, '信息'],
          target,
        );
      }
    }
  }
  scope?.check(target);
}

function applyWeaponFireEffect(weapon, target, buffs, ports, scope) {
  scope?.check(target);
  const fire = buffs.find(
    (buff) => buff.type === callWeaponPort(scope, ports, 'getBuffType', ['火焰伤害'], target),
  );
  const burning =
    fire &&
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRandom', [], target), [], target) <
      fire.value &&
    target.当前生命值 > 0;
  scope?.check(target);
  if (burning) {
    const limited = fire.usesLeft > 0;
    scope?.check(target);
    if (limited) {
      let uses = fire.usesLeft;
      uses--;
      assignWeaponField(scope, fire, 'usesLeft', uses, target);
    } else {
      const permanent = fire.usesLeft === undefined;
      scope?.check(target);
      if (!permanent) {
        const index = buffs.indexOf(fire);
        scope?.check(target);
        if (index > -1) buffs.splice(index, 1);
        scope?.check(target);
      }
    }
    // v1535 still applies this proc when a depleted fire buff was just removed.
    constructWeaponStatus(
      scope,
      callWeaponPort(scope, ports, 'getStatusType', [], target),
      [
        '火焰',
        callWeaponPort(scope, ports, 'getEffectColor', ['火焰'], target),
        '火',
        3,
        null,
        null,
        target,
        2,
      ],
      target,
    );
    invokeWeaponEffect(
      scope,
      callWeaponPort(scope, ports, 'getLog', [], target),
      [`${weaponName(weapon, target, scope)} 点燃了 ${target.类型}！`, '成功'],
      target,
    );
  }
  scope?.check(target);
}

function applyWeaponPoisonEffect(weapon, target, buffs, ports, scope) {
  scope?.check(target);
  const poison = buffs.find(
    (buff) => buff.type === callWeaponPort(scope, ports, 'getBuffType', ['中毒几率'], target),
  );
  const poisoned =
    poison &&
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRandom', [], target), [], target) <
      poison.value &&
    target.当前生命值 > 0;
  scope?.check(target);
  if (poisoned) {
    constructWeaponStatus(
      scope,
      callWeaponPort(scope, ports, 'getStatusType', [], target),
      [
        '中毒',
        callWeaponPort(scope, ports, 'getEffectColor', ['中毒'], target),
        '☠️',
        3,
        null,
        null,
        target,
        1 + Math.floor(weapon.品质 / 2),
      ],
      target,
    );
    invokeWeaponEffect(
      scope,
      callWeaponPort(scope, ports, 'getLog', [], target),
      [`${weaponName(weapon, target, scope)} 使 ${target.类型} 中毒了！`, '成功'],
      target,
    );
  }
  scope?.check(target);
}

function applyWeaponIceEffect(weapon, target, buffs, ports, scope) {
  scope?.check(target);
  const ice = buffs.find(
    (buff) => buff.type === callWeaponPort(scope, ports, 'getBuffType', ['冰冻几率'], target),
  );
  const frozen =
    ice &&
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRandom', [], target), [], target) <
      ice.value &&
    target.当前生命值 > 0;
  scope?.check(target);
  if (frozen) {
    constructWeaponStatus(
      scope,
      callWeaponPort(scope, ports, 'getStatusType', [], target),
      ['冻结', '#2196F3', '冻', 2, null, null, target],
      target,
    );
    invokeWeaponEffect(
      scope,
      callWeaponPort(scope, ports, 'getLog', [], target),
      [`${weaponName(weapon, target, scope)} 冻结了 ${target.类型}！`, '成功'],
      target,
    );
  }
  scope?.check(target);
}

export function applyWeaponElementalEffects(weapon, target, buffs, ports, scope) {
  applyWeaponFireEffect(weapon, target, buffs, ports, scope);
  applyWeaponPoisonEffect(weapon, target, buffs, ports, scope);
  applyWeaponIceEffect(weapon, target, buffs, ports, scope);
}
