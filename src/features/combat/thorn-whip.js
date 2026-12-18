import { settleWeaponUse } from './weapon-usage.js';
import { createObservedItemWorkflowScope } from '../items/workflow-scope.js';
import {
  selectWeaponMethod,
  invokeWeaponMethod,
  callWeaponPort,
  invokeWeaponEffect,
  assignWeaponField,
} from './weapon-calls.js';
import { readWeaponStat, weaponSettlementOptions } from './weapon-stats.js';

/** A blocked line ends the scan; an occupied landing cell does not. */
export function findWhipLanding(scope, startX, startY, dx, dy, distance) {
  const { ports } = scope;
  let destination = { x: startX, y: startY };
  scope.check();
  for (let step = 1; step <= distance; step++) {
    const x = startX + dx * step;
    const y = startY + dy * step;
    if (
      x < 0 ||
      x >= callWeaponPort(scope, ports, 'getSize') ||
      y < 0 ||
      y >= callWeaponPort(scope, ports, 'getSize')
    )
      break;
    if (
      !invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getQuickLine'), [startX, startY, x, y, step])
    )
      break;
    if (invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getPositionAvailable'), [x, y, true]))
      destination = { x, y };
  }
  scope.check();
  return destination;
}

function selectWhipLanding(scope, target, user) {
  const { item: weapon } = scope;
  if (target.固定位置) return { x: target.x, y: target.y };
  const dx = target.x - user.x;
  const dy = target.y - user.y;
  const distance = weapon.自定义数据.get('甩飞距离');
  let x = target.x;
  let y = target.y;
  let directionX = 0;
  let directionY = 0;
  scope.check(target);
  if (dx === 0) directionY = dy > 0 ? 1 : -1;
  else if (dy === 0) directionX = dx > 0 ? 1 : -1;
  else {
    const horizontalX = dx > 0 ? 1 : -1;
    const horizontal = invokeWeaponMethod(
      scope,
      weapon,
      selectWeaponMethod(scope, weapon, '计算最大甩飞距离', target),
      [target.x, target.y, horizontalX, 0, distance],
      target,
    );
    const horizontalDistance = Math.abs(horizontal.x - user.x) + Math.abs(horizontal.y - user.y);
    scope.check(target);
    const verticalY = dy > 0 ? 1 : -1;
    const vertical = invokeWeaponMethod(
      scope,
      weapon,
      selectWeaponMethod(scope, weapon, '计算最大甩飞距离', target),
      [target.x, target.y, 0, verticalY, distance],
      target,
    );
    const verticalDistance = Math.abs(vertical.x - user.x) + Math.abs(vertical.y - user.y);
    scope.check(target);
    if (horizontalDistance >= verticalDistance) directionX = horizontalX;
    else directionY = verticalY;
  }
  // Re-select and re-run the winning direction; an override may return a different landing now.
  const destination = invokeWeaponMethod(
    scope,
    weapon,
    selectWeaponMethod(scope, weapon, '计算最大甩飞距离', target),
    [target.x, target.y, directionX, directionY, distance],
    target,
  );
  x = destination.x;
  y = destination.y;
  scope.check(target);
  return { x, y };
}

function moveWhipTarget(scope, target, destination) {
  const { ports } = scope;
  invokeWeaponMethod(
    scope,
    target,
    callWeaponPort(scope, ports, 'getEntityMethod', [target, '恢复背景类型'], target),
    [],
    target,
  );
  assignWeaponField(scope, target, 'x', destination.x, target);
  assignWeaponField(scope, target, 'y', destination.y, target);
  invokeWeaponMethod(
    scope,
    target,
    callWeaponPort(scope, ports, 'getEntityMethod', [target, '保存新位置类型'], target),
    [destination.x, destination.y],
    target,
  );
  const typeCell = callWeaponPort(scope, ports, 'getDungeon', [], target)[destination.y][destination.x];
  scope.check(target);
  assignWeaponField(
    scope,
    typeCell,
    '类型',
    callWeaponPort(scope, ports, 'getCellTypes', [], target).怪物,
    target,
  );
  const monsterCell = callWeaponPort(scope, ports, 'getDungeon', [], target)[destination.y][destination.x];
  assignWeaponField(scope, monsterCell, '关联怪物', target, target);
  invokeWeaponMethod(
    scope,
    target,
    callWeaponPort(scope, ports, 'getEntityMethod', [target, '处理地形效果'], target),
    [],
    target,
  );
  invokeWeaponMethod(
    scope,
    target,
    callWeaponPort(scope, ports, 'getEntityMethod', [target, '绘制血条'], target),
    [],
    target,
  );
  invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getDraw', [], target), [], target);
}

function reportWhipHit(scope, target, destination, damage) {
  const { item: weapon, ports } = scope;
  const moved = destination.x !== target.x || destination.y !== target.y;
  scope.check(target);
  if (moved) {
    moveWhipTarget(scope, target, destination);
    invokeWeaponEffect(
      scope,
      callWeaponPort(scope, ports, 'getNotify', [], target),
      [`${weapon.名称} 将 ${target.类型} 甩飞了，造成 ${damage.toFixed(1)} 点伤害！`, '成功'],
      target,
    );
  } else {
    invokeWeaponEffect(
      scope,
      callWeaponPort(scope, ports, 'getNotify', [], target),
      [`${weapon.名称} 击中了 ${target.类型} 但未能将其甩飞，造成 ${damage.toFixed(1)} 点伤害！`, '信息'],
      target,
    );
  }
}

/** Selection precedes damage. A lethal hit returns before relocation, settlement and enchantments. */
export function useThornWhip(scope, targets, user = callWeaponPort(scope, scope.ports, 'getPlayer')) {
  scope = createObservedItemWorkflowScope(scope, [user]);
  const { item: weapon, actor, ports } = scope;
  scope.check(user);
  const unavailable = weapon.堆叠数量 <= 0 || weapon.自定义数据.get('冷却剩余') > 0;
  scope.check(user);
  if (unavailable) return 0;
  if (!targets || targets.length === 0) {
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), ['附近没有可甩飞的目标！', '警告']);
    return 0;
  }
  const target = targets[0];
  scope.observe(target);
  const dead = target.当前生命值 <= 0;
  scope.check();
  if (dead) return 0;
  const path = invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getStraightPath'), [
    user.x,
    user.y,
    target.x,
    target.y,
  ]);
  const blocked =
    path.length === 0 ||
    path.length > readWeaponStat(scope, weapon, 'getFinalWeaponAttackRange', '最终攻击范围') + 1;
  scope.check();
  if (blocked) {
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), ['目标太远或路径被阻挡！', '警告']);
    return 0;
  }
  const destination = selectWhipLanding(scope, target, user);
  const life = target.当前生命值;
  scope.check();
  invokeWeaponMethod(scope, target, callWeaponPort(scope, ports, 'getTargetDamage', [target]), [
    readWeaponStat(scope, weapon, 'getWeaponAttackPower', '攻击力'),
    '玩家',
  ]);
  const actualDamage = life - target.当前生命值;
  scope.check();
  const damage = actualDamage > 0 ? actualDamage : 0;
  const killed = target.当前生命值 <= 0;
  scope.check();
  if (killed) return damage;
  reportWhipHit(scope, target, destination, damage);
  settleWeaponUse(
    weapon,
    () => callWeaponPort(scope, ports, 'getDestroyItem'),
    () => callWeaponPort(scope, ports, 'getNotify'),
    actor,
    weaponSettlementOptions(scope, weapon, { check: () => scope.check() }),
  );
  if (damage > 0)
    invokeWeaponMethod(scope, weapon, selectWeaponMethod(scope, weapon, '触发通用附魔'), [[target]]);
  invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRefreshEquipment'));
  return damage;
}
