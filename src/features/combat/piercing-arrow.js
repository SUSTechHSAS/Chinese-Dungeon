import { roundDurability } from '../items/durability.js';
import { settleWeaponUse } from './weapon-usage.js';
import { createObservedItemWorkflowScope } from '../items/workflow-scope.js';
import {
  selectWeaponMethod,
  invokeWeaponMethod,
  callWeaponPort,
  invokeWeaponEffect,
} from './weapon-calls.js';
import { readWeaponStat, weaponSettlementOptions } from './weapon-stats.js';

// Target acquisition and flight have different limits; equal-distance ties keep this order.
const searchDistance = 20;
const directions = Object.freeze(
  [
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
  ].map(Object.freeze),
);

function canArrowAdvance(scope, fromX, fromY, x, y) {
  const { ports } = scope;
  scope.check();
  if (
    x < 0 ||
    x >= callWeaponPort(scope, ports, 'getSize') ||
    y < 0 ||
    y >= callWeaponPort(scope, ports, 'getSize')
  )
    return false;
  if (!invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getCanStep'), [fromX, fromY, x, y]))
    return false;
  const blocked =
    callWeaponPort(scope, ports, 'getDungeon')[y][x].背景类型 ===
    callWeaponPort(scope, ports, 'getCellTypes').墙壁;
  scope.check();
  return !blocked;
}

/** Search all four rays even after finding a candidate; the flight range does not bound this scan. */
export function findPiercingArrowTarget(scope, user) {
  scope = createObservedItemWorkflowScope(scope, [user]);
  scope.check(user);
  let nearest = null;
  let distance = Infinity;
  for (const direction of directions) {
    let currentX = user.x;
    let currentY = user.y;
    for (let step = 1; step <= searchDistance; step++) {
      const x = user.x + direction.dx * step;
      const y = user.y + direction.dy * step;
      scope.check(user);
      if (!canArrowAdvance(scope, currentX, currentY, x, y)) break;
      scope.check(user);
      const cell = callWeaponPort(scope, scope.ports, 'getDungeon')[y][x];
      const present = cell?.关联怪物;
      scope.observe(present);
      if (present) {
        const target = cell.关联怪物;
        scope.observe(target);
        const active =
          target.状态 === callWeaponPort(scope, scope.ports, 'getActiveMonsterState', [], target);
        scope.check(target);
        if (active && step < distance) {
          distance = step;
          nearest = { x, y };
        }
      }
      currentX = x;
      currentY = y;
    }
  }
  scope.check(user);
  return nearest;
}

function arrowFlightDirection(scope, dx, dy) {
  if (Math.abs(dx) >= Math.abs(dy) && dx !== 0) return { dx: Math.sign(dx), dy: 0 };
  if (Math.abs(dy) > Math.abs(dx) && dy !== 0) return { dx: 0, dy: Math.sign(dy) };
  const { ports } = scope;
  // The history reference and its length come from separate live reads in the original expression.
  const history = callWeaponPort(scope, ports, 'getMovementHistory');
  const lastMove = history[callWeaponPort(scope, ports, 'getMovementHistory').length - 1];
  scope.check();
  switch (lastMove) {
    case '右':
      return { dx: 1, dy: 0 };
    case '左':
      return { dx: -1, dy: 0 };
    case '下':
      return { dx: 0, dy: 1 };
    case '上':
      return { dx: 0, dy: -1 };
  }
  if (invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRandom')) < 0.5)
    return { dx: invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRandom')) < 0.5 ? 1 : -1, dy: 0 };
  return { dx: 0, dy: invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRandom')) < 0.5 ? 1 : -1 };
}

export function getPiercingArrowPath(scope, startX, startY, targetX, targetY) {
  const path = [];
  const distance = readWeaponStat(scope, scope.item, 'getFinalWeaponAttackRange', '最终攻击范围');
  const dx = targetX - startX;
  const dy = targetY - startY;
  scope.check();
  const direction = arrowFlightDirection(scope, dx, dy);
  if (direction.dx === 0 && direction.dy === 0) return [];
  let x = startX;
  let y = startY;
  for (let step = 0; step < distance; step++) {
    const nextX = x + direction.dx;
    const nextY = y + direction.dy;
    if (!canArrowAdvance(scope, x, y, nextX, nextY)) break;
    path.push({ x: nextX, y: nextY });
    x = nextX;
    y = nextY;
  }
  scope.check();
  return path;
}

/** Blocked flight is a half-cost, silent-break policy, with its own original evaluation order. */
export function settleBlockedArrow(scope) {
  const { item: weapon, ports } = scope;
  invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), [
    '箭矢无法射出（前方有障碍）！',
    '警告',
  ]);
  const data = weapon.自定义数据;
  const setDurability = selectWeaponMethod(scope, data, 'set');
  invokeWeaponMethod(scope, data, setDurability, [
    '耐久',
    roundDurability(weapon.自定义数据.get('耐久') -
      readWeaponStat(scope, weapon, 'getWeaponDurabilityCost', '耐久消耗') * 0.5),
  ]);
  const broken = weapon.自定义数据.get('耐久') <= 0;
  scope.check();
  if (broken)
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getDestroyItem'), [weapon.唯一标识, true]);
  const cooldownData = weapon.自定义数据;
  invokeWeaponMethod(scope, cooldownData, selectWeaponMethod(scope, cooldownData, 'set'), [
    '冷却剩余',
    readWeaponStat(scope, weapon, 'getFinalWeaponCooldown', '最终冷却回合'),
  ]);
  invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRefreshEquipment'));
  return 0;
}

function hitArrowCell(scope, cell, shot) {
  // Keep the four independent monster-property reads, including replacement getters.
  const present = cell?.关联怪物;
  scope.observe(present);
  if (!present) return;
  const living = cell.关联怪物;
  scope.observe(living);
  const alive = living.当前生命值 > 0;
  scope.check(living);
  if (!alive) return;
  const candidate = cell.关联怪物;
  scope.observe(candidate);
  if (shot.targets.has(candidate)) return;
  const target = cell.关联怪物;
  scope.observe(target);
  shot.targets.add(target);
  shot.penetrations++;
  const life = target.当前生命值;
  scope.check(target);
  invokeWeaponMethod(
    scope,
    target,
    callWeaponPort(scope, scope.ports, 'getTargetDamage', [target], target),
    [readWeaponStat(scope, scope.item, 'getWeaponAttackPower', '攻击力'), '玩家'],
    target,
  );
  const damage = life - target.当前生命值;
  scope.check(target);
  if (damage > 0) shot.damage += damage;
}

function pierceArrowPath(scope, path) {
  const shot = { targets: new Set(), penetrations: 0, damage: 0 };
  for (const node of path) {
    const enough = shot.penetrations >= scope.item.自定义数据.get('攻击目标数');
    scope.check();
    if (enough) break;
    const cell = callWeaponPort(scope, scope.ports, 'getDungeon')[node.y]?.[node.x];
    scope.check();
    hitArrowCell(scope, cell, shot);
  }
  scope.check();
  return shot;
}

function reportArrowHit(scope, path, shot) {
  const { item: weapon, ports } = scope;
  if (shot.targets.size > 0) {
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), [
      `${weapon.名称} 穿透了 ${shot.targets.size} 个目标，共造成 ${shot.damage.toFixed(1)} 点伤害！`,
      '成功',
    ]);
    const targets = Array.from(shot.targets);
    if (shot.damage > 0)
      invokeWeaponMethod(scope, weapon, selectWeaponMethod(scope, weapon, '触发通用附魔'), [targets]);
  } else if (path.length > 0) {
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), [
      `${weapon.名称} 未击中任何目标。`,
      '信息',
    ]);
  }
  scope.check();
}

export function usePiercingArrow(scope, user = callWeaponPort(scope, scope.ports, 'getPlayer')) {
  scope = createObservedItemWorkflowScope(scope, [user]);
  const { item: weapon, actor, ports } = scope;
  scope.check(user);
  const unavailable = weapon.堆叠数量 <= 0 || weapon.自定义数据.get('冷却剩余') > 0;
  scope.check(user);
  if (unavailable) return 0;
  const target = invokeWeaponMethod(
    scope,
    weapon,
    selectWeaponMethod(scope, weapon, '寻找直线方向目标', user),
    [user],
    user,
  );
  let targetX, targetY;
  if (target) {
    targetX = target.x;
    targetY = target.y;
  } else {
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), ['攻击范围内无可攻击怪物', '错误']);
    return 0;
  }
  const path = invokeWeaponMethod(
    scope,
    weapon,
    selectWeaponMethod(scope, weapon, '获取固定距离直线路径', user),
    [user.x, user.y, targetX, targetY],
    user,
  );
  const blocked = path.length === 0;
  scope.check(user);
  if (blocked) return settleBlockedArrow(scope);
  const shot = pierceArrowPath(scope, path);
  invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getCellEffect'), [path, 'C0C0C0']);
  settleWeaponUse(
    weapon,
    () => callWeaponPort(scope, ports, 'getDestroyItem'),
    () => callWeaponPort(scope, ports, 'getNotify'),
    actor,
    weaponSettlementOptions(scope, weapon, { check: () => scope.check() }),
  );
  reportArrowHit(scope, path, shot);
  invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRefreshEquipment'));
  return shot.damage;
}
