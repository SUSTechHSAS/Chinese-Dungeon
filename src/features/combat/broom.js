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

function assertBroomScope(actor, scope) {
  if (!scope || scope.actor !== actor || !scope.item || !scope.ports)
    throw new TypeError('Broom requires an explicit actor and weapon capabilities');
  scope.check();
}

export function findNearestBroomMonster(actor, scope, user) {
  assertBroomScope(actor, scope);
  const { ports } = scope;
  let nearest = null;
  let shortest = Infinity;

  callWeaponPort(scope, ports, 'getBroomMonsters').forEach((monster) => {
    if (monster.状态 === callWeaponPort(scope, ports, 'getActiveMonsterState') && monster.当前生命值 > 0) {
      if (!canWeaponAttackTarget(scope, monster)) return;
      const lineOfSight = callWeaponPort(scope, ports, 'getLineOfSight');
      if (invokeWeaponEffect(scope, lineOfSight, [user.x, user.y, monster.x, monster.y, 999])) {
        const distance = Math.abs(user.x - monster.x) + Math.abs(user.y - monster.y);
        if (distance < shortest) {
          shortest = distance;
          nearest = monster;
        }
      }
    }
  });
  return nearest;
}

function chooseBroomDirection(scope, user, target) {
  let targetX;
  let targetY;
  if (target) {
    targetX = target.x;
    targetY = target.y;
  } else {
    const firstHistory = callWeaponPort(scope, scope.ports, 'getMovementHistory');
    const historyIndex = callWeaponPort(scope, scope.ports, 'getMovementHistory').length - 1;
    const lastMove = firstHistory[historyIndex];
    let dx = 1;
    let dy = 0;
    if (lastMove === '上') {
      dx = 0;
      dy = -1;
    } else if (lastMove === '下') {
      dx = 0;
      dy = 1;
    } else if (lastMove === '左') {
      dx = -1;
      dy = 0;
    }
    targetX = user.x + dx * 3;
    targetY = user.y + dy * 3;
  }

  const dx = targetX - user.x;
  const dy = targetY - user.y;
  const direction = { dx: 0, dy: 0 };
  const majorAxis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
  if (majorAxis === 'x') {
    direction.dx = dx === 0 ? 1 : Math.sign(dx);
  } else {
    direction.dy = dy === 0 ? 1 : Math.sign(dy);
  }
  return { majorAxis, direction };
}

function clearBroomObstacle(scope, cell, x, y, result) {
  const { ports } = scope;
  if (
    cell?.关联物品 instanceof callWeaponPort(scope, ports, 'getEntityType', ['蛛网']) ||
    cell?.关联物品 instanceof callWeaponPort(scope, ports, 'getEntityType', ['渔网陷阱']) ||
    cell?.关联物品 instanceof callWeaponPort(scope, ports, 'getEntityType', ['灌木丛'])
  ) {
    if (cell.关联物品 instanceof callWeaponPort(scope, ports, 'getEntityType', ['灌木丛'])) {
      const random = callWeaponPort(scope, ports, 'getRandom');
      if (invokeWeaponEffect(scope, random) < 0.4) {
        const Bush = callWeaponPort(scope, ports, 'getEntityType', ['灌木丛']);
        const drop = new Bush({ 能否拾起: true, 堆叠数量: 1 });
        const placeItem = callWeaponPort(scope, ports, 'getPlaceItem');
        if (invokeWeaponEffect(scope, placeItem, [drop, x, y])) {
          const notify = callWeaponPort(scope, ports, 'getNotify');
          invokeWeaponEffect(scope, notify, ['你从灌木丛中清理出了一些枝条。', '成功']);
        }
      }
    }

    const showCellEffect = callWeaponPort(scope, ports, 'getCellEffect');
    invokeWeaponEffect(scope, showCellEffect, [[{ x, y }], 'FFFFFF', 0]);
    const obstacle = cell.关联物品;
    const remove = selectWeaponMethod(scope, obstacle, '移除自身');
    invokeWeaponMethod(scope, obstacle, remove, []);
    result.cleanedCount++;
    result.attackCells.add(`${x},${y}`);
  }
}

function attackBroomCell(scope, user, cell, x, y, result) {
  const { ports } = scope;
  const pathRule = callWeaponPort(scope, ports, 'getStraightPath');
  const path = invokeWeaponEffect(scope, pathRule, [user.x, user.y, x, y]);
  let pathIsClear = true;
  if (path.length > 1) {
    for (let index = 1; index < path.length; index++) {
      const canMove = callWeaponPort(scope, ports, 'getCanStep');
      if (
        !invokeWeaponEffect(scope, canMove, [
          path[index - 1].x,
          path[index - 1].y,
          path[index].x,
          path[index].y,
          true,
        ])
      ) {
        pathIsClear = false;
        break;
      }
    }
  }

  if (pathIsClear) {
    result.attackCells.add(`${x},${y}`);
    if (cell?.关联怪物 && cell.关联怪物.当前生命值 > 0 && !result.hitMonsters.has(cell.关联怪物)) {
      const monster = cell.关联怪物;
      if (!canWeaponAttackTarget(scope, monster)) return;
      result.hitMonsters.add(monster);
      const healthBefore = monster.当前生命值;
      const receiveDamage = selectWeaponTargetDamage(scope, monster);
      invokeWeaponMethod(scope, monster, receiveDamage, [
        readWeaponStat(scope, scope.item, 'getWeaponAttackPower', '攻击力'),
        user,
      ]);
      const actualDamage = healthBefore - monster.当前生命值;
      if (actualDamage > 0) result.totalDamage += actualDamage;
    }
  }
}

function sweepBroomCell(scope, user, majorAxis, direction, index, offset, result) {
  const width = index * 2 - 1;
  let x;
  let y;
  if (majorAxis === 'x') {
    x = user.x + index * direction.dx;
    y = user.y + offset;
  } else {
    x = user.x + offset;
    y = user.y + index * direction.dy;
  }

  const { ports } = scope;
  if (
    x >= 0 &&
    x < callWeaponPort(scope, ports, 'getSize') &&
    y >= 0 &&
    y < callWeaponPort(scope, ports, 'getSize')
  ) {
    const cell = callWeaponPort(scope, ports, 'getBroomCell', [y, x]);
    clearBroomObstacle(scope, cell, x, y, result);
    attackBroomCell(scope, user, cell, x, y, result);
  }
}

function presentBroomResult(actor, scope, result, target, user) {
  const { item, ports } = scope;
  if (result.hitMonsters.size === 0 && result.cleanedCount === 0 && !target) {
    const notify = callWeaponPort(scope, ports, 'getNotify');
    invokeWeaponEffect(scope, notify, [`${item.名称} 挥了个空！`, '信息']);
  }

  const formattedCells = Array.from(result.attackCells).map((coordinate) => {
    const [x, y] = coordinate.split(',').map(Number);
    return { x, y };
  });
  if (formattedCells.length > 0) {
    const showCellEffect = callWeaponPort(scope, ports, 'getCellEffect');
    invokeWeaponEffect(scope, showCellEffect, [formattedCells, 'A9A9A9', 20]);
  }

  settleWeaponUse(
    item,
    () => callWeaponPort(scope, ports, 'getDestroyItem'),
    undefined,
    actor,
    weaponSettlementOptions(scope, scope.item, { check: () => scope.check() }),
  );

  if (result.hitMonsters.size > 0 || result.cleanedCount > 0) {
    let message = `${item.名称} `;
    if (result.hitMonsters.size > 0) message += `击中 ${result.hitMonsters.size} 敌 `;
    if (result.cleanedCount > 0) message += `扫除 ${result.cleanedCount} 蛛网`;
    const notify = callWeaponPort(scope, ports, 'getNotify');
    invokeWeaponEffect(scope, notify, [message, '成功']);

    if (result.hitMonsters.size > 0) {
      const enchantments = selectWeaponMethod(scope, item, '触发通用附魔');
      invokeWeaponMethod(scope, item, enchantments, [Array.from(result.hitMonsters)]);
    }
  }

  const refreshEquipment = callWeaponPort(scope, ports, 'getRefreshEquipment');
  invokeWeaponEffect(scope, refreshEquipment);
  return result.totalDamage;
}

export function useBroom(actor, scope, targetMonsters, targetPaths, user, selectNearest) {
  assertBroomScope(actor, scope);
  const { item, ports } = scope;
  if (item.堆叠数量 <= 0 || item.自定义数据.get('冷却剩余') > 0) return 0;

  const nearestRule = selectNearest();
  const target = invokeWeaponMethod(scope, item, nearestRule, [user, actor]);
  const { majorAxis, direction } = chooseBroomDirection(scope, user, target);
  const attackRange = readWeaponStat(scope, item, 'getFinalWeaponAttackRange', '最终攻击范围');
  const result = { attackCells: new Set(), hitMonsters: new Set(), totalDamage: 0, cleanedCount: 0 };

  for (let index = 1; index <= attackRange; index++) {
    const width = index * 2 - 1;
    for (let offset = -Math.floor(width / 2); offset <= Math.floor(width / 2); offset++) {
      sweepBroomCell(scope, user, majorAxis, direction, index, offset, result);
    }
  }

  return presentBroomResult(actor, scope, result, target, user);
}

function chainBroomScope(scope) {
  const ports = Object.create(scope.ports);
  Object.defineProperties(ports, {
    getBroomMonsters: { value: () => callWeaponPort(scope, scope.ports, 'getAllMonsters') },
    getBroomCell: { value: (y, x) => callWeaponPort(scope, scope.ports, 'getDungeon')[y]?.[x] },
  });
  return Object.freeze({ ...scope, ports });
}

export function getBroomWeaponMethods() {
  return {
    使用: (scope, targets, paths, user) =>
      useBroom(
        scope.actor,
        chainBroomScope(scope),
        targets,
        paths,
        user === undefined ? scope.actor.position : user,
        () => scope.item.寻找最近的可攻击怪物,
      ),
    寻找最近的可攻击怪物: (scope, user) => findNearestBroomMonster(scope.actor, chainBroomScope(scope), user),
  };
}
