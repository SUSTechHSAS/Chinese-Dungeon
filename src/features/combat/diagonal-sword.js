import { settleWeaponUse } from './weapon-usage.js';
import { readWeaponStat, weaponSettlementOptions } from './weapon-stats.js';
import {
  callWeaponPort,
  canWeaponAttackTarget,
  invokeWeaponEffect,
  invokeWeaponMethod,
  selectWeaponMethod,
  selectWeaponTargetDamage,
} from './weapon-calls.js';

function inBounds(scope, x, y) {
  const { ports } = scope;
  return (
    x >= 0 &&
    x < callWeaponPort(scope, ports, 'getSize') &&
    y >= 0 &&
    y < callWeaponPort(scope, ports, 'getSize')
  );
}

function hitCell(scope, cell, attack, hitMonsters, result) {
  const monster = cell?.关联怪物;
  if (!monster || !(cell.关联怪物.当前生命值 > 0) || hitMonsters.has(cell.关联怪物)) return;
  const target = cell.关联怪物;
  if (!canWeaponAttackTarget(scope, target)) return;
  const health = target.当前生命值;
  const damage = selectWeaponTargetDamage(scope, target);
  invokeWeaponMethod(scope, target, damage, [attack, '玩家'], target);
  const actualDamage = health - target.当前生命值;
  if (actualDamage > 0) {
    result.totalDamage += actualDamage;
    hitMonsters.add(target);
  }
}

function sweepDirection(scope, user, direction, attack, hitMonsters, result) {
  const { ports } = scope;
  for (let distance = 0; distance <= 2; distance++) {
    const x = user.x + direction.dx * distance;
    const y = user.y + direction.dy * distance;
    const previousX = user.x + direction.dx * (distance - 1);
    const previousY = user.y + direction.dy * (distance - 1);
    const canMove = callWeaponPort(scope, ports, 'getCanStep');
    if (!invokeWeaponEffect(scope, canMove, [previousX, previousY, x, y])) break;
    if (!inBounds(scope, x, y)) break;
    result.affectedCells.push({ x, y });
    hitCell(scope, callWeaponPort(scope, ports, 'getDungeon')[y]?.[x], attack, hitMonsters, result);
  }
}

function settleDiagonalSword(scope, hitMonsters, result) {
  const { item, actor, ports } = scope;
  settleWeaponUse(
    item,
    () => callWeaponPort(scope, ports, 'getDestroyItem'),
    () => callWeaponPort(scope, ports, 'getNotify'),
    actor,
    weaponSettlementOptions(scope, scope.item, { check: () => scope.check() }),
  );

  if (hitMonsters.size > 0) {
    const notify = callWeaponPort(scope, ports, 'getNotify');
    invokeWeaponEffect(scope, notify, [
      `${item.名称} 击中了 ${hitMonsters.size} 个目标，共造成 ${result.totalDamage.toFixed(1)} 点伤害！`,
      '成功',
    ]);
    const targets = Array.from(hitMonsters);
    const enchantments = selectWeaponMethod(scope, item, '触发通用附魔');
    invokeWeaponMethod(scope, item, enchantments, [targets]);
  } else {
    const notify = callWeaponPort(scope, ports, 'getNotify');
    invokeWeaponEffect(scope, notify, [`${item.名称} 挥了个空！`, '信息']);
  }

  const refresh = callWeaponPort(scope, ports, 'getRefreshEquipment');
  invokeWeaponEffect(scope, refresh);
}

/** Execute the four diagonal sweeps with an explicit actor-bound weapon scope. */
export function useDiagonalSword(scope, user) {
  const { item } = scope;
  scope.check(user);
  if (item.堆叠数量 <= 0 || item.自定义数据.get('冷却剩余') > 0) return 0;

  const attack = readWeaponStat(scope, item, 'getWeaponAttackPower', '攻击力');
  const hitMonsters = new Set();
  const result = { totalDamage: 0, affectedCells: [] };
  const directions = [
    { dx: -1, dy: -1 },
    { dx: 1, dy: -1 },
    { dx: -1, dy: 1 },
    { dx: 1, dy: 1 },
  ];
  directions.forEach((direction) => sweepDirection(scope, user, direction, attack, hitMonsters, result));

  const showCells = callWeaponPort(scope, scope.ports, 'getCellEffect');
  invokeWeaponEffect(scope, showCells, [result.affectedCells, 'C0C0C0']);
  settleDiagonalSword(scope, hitMonsters, result);
  return result.totalDamage;
}

/** Chain enchantments invoke the native override without an extra public actor argument. */
export function getDiagonalSwordWeaponMethods() {
  return {
    使用: (scope, _targets, _paths, user) =>
      useDiagonalSword(scope, user === undefined ? scope.actor.position : user),
  };
}
