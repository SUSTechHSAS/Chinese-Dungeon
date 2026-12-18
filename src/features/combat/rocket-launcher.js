import { settleWeaponUse } from './weapon-usage.js';
import { readWeaponStat, weaponSettlementOptions } from './weapon-stats.js';
import { createObservedItemWorkflowScope } from '../items/workflow-scope.js';
import {
  assignWeaponField,
  canWeaponAttackTarget,
  callWeaponPort,
  invokeWeaponEffect,
  invokeWeaponMethod,
  selectWeaponMethod,
} from './weapon-calls.js';

const directions = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

function readData(scope, item, key) {
  const data = item.自定义数据;
  return invokeWeaponMethod(scope, data, selectWeaponMethod(scope, data, 'get', item), [key], item);
}

function writeData(scope, item, key, value) {
  const data = item.自定义数据;
  return invokeWeaponMethod(scope, data, selectWeaponMethod(scope, data, 'set', item), [key, value], item);
}

function hasAvailableNeighbor(scope, monster) {
  return directions.some(([dx, dy]) => {
    const available = callWeaponPort(scope, scope.ports, 'getPositionAvailable');
    return invokeWeaponEffect(scope, available, [monster.x + dx, monster.y + dy, false], monster);
  });
}

function findAmmo(scope) {
  const inventory = callWeaponPort(scope, scope.ports, 'getInventory');
  const bomb = [...inventory.values()].find((item) => {
    const type = callWeaponPort(scope, scope.ports, 'getEntityType', ['炸弹']);
    return (
      item instanceof type &&
      !item.是否隐藏 &&
      (typeof scope.ports.canUseAmmo !== 'function' ||
        callWeaponPort(scope, scope.ports, 'canUseAmmo', [item]))
    );
  });
  if (bomb) scope.observe(bomb);
  return bomb;
}

function findTarget(scope, user, item) {
  const monsters = callWeaponPort(scope, scope.ports, 'getAllMonsters');
  let candidates = monsters.filter(
    (monster) =>
      monster.状态 === callWeaponPort(scope, scope.ports, 'getActiveMonsterState') &&
      monster.当前生命值 > 0 &&
      canWeaponAttackTarget(scope, monster) &&
      Math.abs(monster.x - user.x) + Math.abs(monster.y - user.y) <=
        readWeaponStat(scope, item, 'getFinalWeaponAttackRange', '最终攻击范围') &&
      invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, 'getLineOfSight'), [
        user.x,
        user.y,
        monster.x,
        monster.y,
        readWeaponStat(scope, item, 'getFinalWeaponAttackRange', '最终攻击范围'),
      ]),
  );

  candidates = candidates.filter((monster) => hasAvailableNeighbor(scope, monster));
  candidates.sort((left, right) => {
    const leftDistance = Math.abs(left.x - user.x) + Math.abs(left.y - user.y);
    const rightDistance = Math.abs(right.x - user.x) + Math.abs(right.y - user.y);
    return leftDistance - rightDistance;
  });
  return candidates[0];
}

function choosePlacement(scope, monster, user) {
  const orderedDirections = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  orderedDirections.sort((left, right) => {
    const leftDistance = Math.abs(monster.x + left[0] - user.x) + Math.abs(monster.y + left[1] - user.y);
    const rightDistance = Math.abs(monster.x + right[0] - user.x) + Math.abs(monster.y + right[1] - user.y);
    return leftDistance - rightDistance;
  });

  for (const [dx, dy] of orderedDirections) {
    const x = monster.x + dx;
    const y = monster.y + dy;
    const available = callWeaponPort(scope, scope.ports, 'getPositionAvailable');
    if (invokeWeaponEffect(scope, available, [x, y, false])) return { x, y };
  }
  return null;
}

function launchProjectile(scope, ammo, placement) {
  const { item: weapon, actor, ports } = scope;
  scope.check(ammo);
  const clone = callWeaponPort(scope, ports, 'getCloneItem');
  const projectile = invokeWeaponEffect(scope, clone, [ammo], ammo);

  if (ammo.堆叠数量 > 1) {
    assignWeaponField(scope, ammo, '堆叠数量', ammo.堆叠数量 - 1, ammo);
  } else {
    const destroy = callWeaponPort(scope, ports, 'getDestroyItem');
    invokeWeaponEffect(scope, destroy, [ammo.唯一标识, true], ammo);
  }
  invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRefreshInventory'));

  assignWeaponField(scope, projectile, '堆叠数量', 1, projectile);
  assignWeaponField(scope, projectile, '能否拾起', false, projectile);
  writeData(scope, projectile, '倒计时', 1);
  writeData(scope, projectile, '爆炸时间', 1);
  if (weapon.强化) {
    const baseDamage = readData(scope, projectile, '伤害') || 30;
    writeData(scope, projectile, '伤害', Math.round(baseDamage * 1.5));
    const baseRange = readData(scope, projectile, '爆炸范围') || 3;
    writeData(scope, projectile, '爆炸范围', baseRange + 1);
  }

  const placed = invokeWeaponEffect(
    scope,
    callWeaponPort(scope, ports, 'getPlaceItem'),
    [projectile, placement.x, placement.y],
    projectile,
  );
  if (placed) {
    callWeaponPort(scope, ports, 'getWorldTimers').push(projectile);
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), [
      `发射了 ${projectile.名称}！`,
      '成功',
    ]);
  }
  scope.check(actor);
}

/** Complete rocket-launcher strategy, including its delayed shared-world projectile stage. */
export function useRocketLauncher(scope, _targets, _paths, user) {
  scope = createObservedItemWorkflowScope(scope, [user]);
  const { item, actor, ports } = scope;
  scope.check(user);
  if (item.堆叠数量 <= 0 || readData(scope, item, '冷却剩余') > 0) return 0;

  const ammo = findAmmo(scope);
  if (!ammo) {
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), [
      '背包中没有炸弹或药水弹！',
      '错误',
    ]);
    return 0;
  }

  const target = findTarget(scope, user, item);
  if (!target) {
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), [
      '视野内没有符合条件的目标！',
      '错误',
    ]);
    return 0;
  }

  const placement = choosePlacement(scope, target, user);
  if (!placement) {
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), [
      '目标周围没有空间放置炸弹！',
      '警告',
    ]);
    return 0;
  }

  const getPath = callWeaponPort(scope, ports, 'getStraightPath');
  const path = invokeWeaponEffect(scope, getPath, [user.x, user.y, placement.x, placement.y]);
  if (path.length > 1) {
    const effect = callWeaponPort(scope, ports, 'getCellEffect');
    invokeWeaponEffect(scope, effect, [path.slice(1), 'FF4500', 30]);
  }

  if (typeof ports.scheduleProjectile === 'function') {
    if (!callWeaponPort(scope, ports, 'scheduleProjectile', [ammo, placement, path.length * 30])) return 0;
  } else {
    const timeout = callWeaponPort(scope, ports, 'getSetTimeout');
    invokeWeaponEffect(scope, timeout, [() => launchProjectile(scope, ammo, placement), path.length * 30]);
  }
  settleWeaponUse(
    item,
    () => callWeaponPort(scope, ports, 'getDestroyItem'),
    undefined,
    actor,
    weaponSettlementOptions(scope, item, { check: () => scope.check() }),
  );
  invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRefreshEquipment'));
  return 1;
}
