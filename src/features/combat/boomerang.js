import { roundDurability } from '../items/durability.js';
import { settleWeaponUse } from './weapon-usage.js';
import { createObservedItemWorkflowScope } from '../items/workflow-scope.js';
import { readWeaponStat, weaponSettlementOptions } from './weapon-stats.js';
import {
  callWeaponPort,
  canWeaponAttackTarget,
  invokeWeaponEffect,
  invokeWeaponMethod,
  selectWeaponMethod,
  selectWeaponTargetDamage,
} from './weapon-calls.js';

function scopedGeometryPorts(scope) {
  return {
    acceptTarget: (target) => canWeaponAttackTarget(scope, target),
    read(name, ...args) {
      if (name === 'getWallType') return callWeaponPort(scope, scope.ports, 'getCellTypes').墙壁;
      return callWeaponPort(scope, scope.ports, name, args);
    },
    invoke(name, getArgs) {
      const method = callWeaponPort(scope, scope.ports, name);
      return invokeWeaponEffect(scope, method, getArgs());
    },
  };
}

/** Actor-free geometry shared by monster skills and the player-owned attack. */
export function getBoomerangPath(item, startX, startY, targetX, targetY, ports) {
  const path = [];
  const fixedDistance = ports.read('getFinalWeaponAttackRange', item);
  const dxTotal = targetX - startX;
  const dyTotal = targetY - startY;
  let currentX = startX;
  let currentY = startY;
  let dirX = 0;
  let dirY = 0;

  if (Math.abs(dxTotal) >= Math.abs(dyTotal)) {
    dirX = Math.sign(dxTotal) || (ports.invoke('getRandom', () => []) < 0.5 ? 1 : -1);
    dirY = 0;
  } else {
    dirX = 0;
    dirY = Math.sign(dyTotal) || (ports.invoke('getRandom', () => []) < 0.5 ? 1 : -1);
  }

  if (dirX === 0 && dirY === 0) return [];

  for (let index = 0; index < fixedDistance; index++) {
    const nextX = currentX + dirX;
    const nextY = currentY + dirY;
    if (nextX < 0 || nextX >= ports.read('getSize') || nextY < 0 || nextY >= ports.read('getSize')) break;
    if (!ports.invoke('getCanStep', () => [currentX, currentY, nextX, nextY])) break;
    if (ports.read('getDungeon')[nextY][nextX].背景类型 === ports.read('getWallType')) break;
    path.push({ x: nextX, y: nextY });
    currentX = nextX;
    currentY = nextY;
  }
  return path;
}

export function findBoomerangTarget(item, user, ports) {
  ports.check?.(user);
  const directions = [
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
  ];
  let nearest = null;
  let shortest = Infinity;
  const searchDistance = 20;

  for (const direction of directions) {
    let currentX = user.x;
    let currentY = user.y;
    for (let distance = 1; distance <= searchDistance; distance++) {
      const x = user.x + direction.dx * distance;
      const y = user.y + direction.dy * distance;
      if (x < 0 || x >= ports.read('getSize') || y < 0 || y >= ports.read('getSize')) break;
      if (!ports.invoke('getCanStep', () => [currentX, currentY, x, y])) break;
      if (ports.read('getDungeon')[y][x].背景类型 === ports.read('getWallType')) break;

      const cell = ports.read('getDungeon')[y][x];
      if (cell?.关联怪物 && cell.关联怪物.状态 === ports.read('getActiveMonsterState')) {
        if (ports.acceptTarget && !ports.acceptTarget(cell.关联怪物)) {
          currentX = x;
          currentY = y;
          continue;
        }
        const distanceToTarget = distance;
        if (distanceToTarget < shortest) {
          shortest = distanceToTarget;
          nearest = { x, y };
        }
      }
      currentX = x;
      currentY = y;
    }
  }
  return nearest;
}

export function useBoomerang(scope, _targets, _paths, user) {
  scope = createObservedItemWorkflowScope(scope, [user]);
  const { item, actor, ports } = scope;
  const attacker = user === undefined ? actor.position : user;
  scope.check(attacker);
  if (item.堆叠数量 <= 0 || item.自定义数据.get('冷却剩余') > 0) return 0;

  const findTarget = selectWeaponMethod(scope, item, '寻找直线方向目标');
  const target = invokeWeaponMethod(scope, item, findTarget, [attacker]);
  let targetX;
  let targetY;
  if (target) {
    targetX = target.x;
    targetY = target.y;
  } else {
    targetX = attacker.x;
    targetY = attacker.y - 1;
  }

  const getPath = selectWeaponMethod(scope, item, '获取固定距离轴向路径');
  const outboundPath = invokeWeaponMethod(scope, item, getPath, [attacker.x, attacker.y, targetX, targetY]);
  if (outboundPath.length === 0) {
    const notify = callWeaponPort(scope, ports, 'getNotify');
    invokeWeaponEffect(scope, notify, ['回旋镖无法掷出（前方有障碍）！', '警告']);
    const data = item.自定义数据;
    const set = selectWeaponMethod(scope, data, 'set');
    invokeWeaponMethod(scope, data, set, [
      '耐久',
      roundDurability(item.自定义数据.get('耐久') - readWeaponStat(scope, item, 'getWeaponDurabilityCost', '耐久消耗') * 0.5),
    ]);
    if (item.自定义数据.get('耐久') <= 0) {
      const destroy = callWeaponPort(scope, ports, 'getDestroyItem');
      invokeWeaponEffect(scope, destroy, [item.唯一标识, true]);
    }
    const cooldownData = item.自定义数据;
    const setCooldown = selectWeaponMethod(scope, cooldownData, 'set');
    invokeWeaponMethod(scope, cooldownData, setCooldown, [
      '冷却剩余',
      readWeaponStat(scope, item, 'getFinalWeaponCooldown', '最终冷却回合'),
    ]);
    const refresh = callWeaponPort(scope, ports, 'getRefreshEquipment');
    invokeWeaponEffect(scope, refresh);
    return 0;
  }

  let totalDamage = 0;
  const outboundHits = new Set();
  const returnHits = new Set();
  for (const node of outboundPath) {
    const cell = callWeaponPort(scope, ports, 'getDungeon')[node.y]?.[node.x];
    if (cell?.关联怪物 && cell.关联怪物.当前生命值 > 0 && !outboundHits.has(cell.关联怪物)) {
      const monster = cell.关联怪物;
      if (!canWeaponAttackTarget(scope, monster)) continue;
      const health = monster.当前生命值;
      const damage = selectWeaponTargetDamage(scope, monster);
      invokeWeaponMethod(
        scope,
        monster,
        damage,
        [readWeaponStat(scope, item, 'getWeaponAttackPower', '攻击力'), '玩家'],
        monster,
      );
      const actualDamage = health - monster.当前生命值;
      if (actualDamage > 0) totalDamage += actualDamage;
      outboundHits.add(monster);
      if (outboundHits.size >= item.自定义数据.get('攻击目标数')) break;
    }
  }

  const returnPath = [];
  let currentX = outboundPath.length > 0 ? outboundPath[outboundPath.length - 1].x : attacker.x;
  let currentY = outboundPath.length > 0 ? outboundPath[outboundPath.length - 1].y : attacker.y;
  for (let index = outboundPath.length - 1; index >= 0; index--) {
    const targetNode = outboundPath[index];
    const canStep = callWeaponPort(scope, ports, 'getCanStep');
    if (!invokeWeaponEffect(scope, canStep, [currentX, currentY, targetNode.x, targetNode.y])) break;
    if (
      callWeaponPort(scope, ports, 'getDungeon')[targetNode.y][targetNode.x].背景类型 ===
      callWeaponPort(scope, ports, 'getCellTypes').墙壁
    )
      break;

    returnPath.push({ x: targetNode.x, y: targetNode.y });
    const cell = callWeaponPort(scope, ports, 'getDungeon')[targetNode.y]?.[targetNode.x];
    if (cell?.关联怪物 && cell.关联怪物.当前生命值 > 0 && !returnHits.has(cell.关联怪物)) {
      const monster = cell.关联怪物;
      if (!canWeaponAttackTarget(scope, monster)) {
        currentX = targetNode.x;
        currentY = targetNode.y;
        continue;
      }
      const multiplier = outboundHits.has(monster) ? 0.8 : 1;
      const health = monster.当前生命值;
      const damage = selectWeaponTargetDamage(scope, monster);
      invokeWeaponMethod(
        scope,
        monster,
        damage,
        [readWeaponStat(scope, item, 'getWeaponAttackPower', '攻击力') * multiplier, '玩家'],
        monster,
      );
      const actualDamage = health - monster.当前生命值;
      if (actualDamage > 0) totalDamage += actualDamage;
      returnHits.add(monster);
      if (returnHits.size >= item.自定义数据.get('攻击目标数')) break;
    }
    currentX = targetNode.x;
    currentY = targetNode.y;
  }

  const outboundEffect = callWeaponPort(scope, ports, 'getCellEffect');
  invokeWeaponEffect(scope, outboundEffect, [outboundPath, '00FF00']);
  if (returnPath.length > 0) {
    const timer = callWeaponPort(scope, ports, 'getSetTimeout');
    invokeWeaponEffect(scope, timer, [
      () => {
        const effect = callWeaponPort(scope, ports, 'getCellEffect');
        invokeWeaponEffect(scope, effect, [returnPath.slice(), 'FFFF00']);
      },
      450,
    ]);
  }

  settleWeaponUse(
    item,
    () => callWeaponPort(scope, ports, 'getDestroyItem'),
    () => callWeaponPort(scope, ports, 'getNotify'),
    actor,
    weaponSettlementOptions(scope, item, { check: () => scope.check() }),
  );

  const totalHits = new Set([...outboundHits, ...returnHits]).size;
  if (totalHits > 0) {
    const notify = callWeaponPort(scope, ports, 'getNotify');
    invokeWeaponEffect(scope, notify, [
      `${item.名称} 击中了 ${totalHits} 个目标，共造成 ${totalDamage.toFixed(1)} 点伤害！`,
      '成功',
    ]);
  }
  const refresh = callWeaponPort(scope, ports, 'getRefreshEquipment');
  invokeWeaponEffect(scope, refresh);
  return totalDamage;
}

export function useBoomerangPathForScope(scope, startX, startY, targetX, targetY) {
  scope = createObservedItemWorkflowScope(scope);
  const ports = scopedGeometryPorts(scope);
  return getBoomerangPath(scope.item, startX, startY, targetX, targetY, ports);
}

export function findBoomerangTargetForScope(scope, user) {
  scope = createObservedItemWorkflowScope(scope, [user]);
  return findBoomerangTarget(scope.item, user, scopedGeometryPorts(scope));
}

export function getBoomerangWeaponMethods() {
  return {
    使用: (scope, targets, paths, user) => useBoomerang(scope, targets, paths, user),
    寻找直线方向目标: (scope, user) => findBoomerangTargetForScope(scope, user),
    获取固定距离轴向路径: (scope, startX, startY, targetX, targetY) =>
      useBoomerangPathForScope(scope, startX, startY, targetX, targetY),
  };
}
