import { roundDurability } from '../items/durability.js';
import {
  callWeaponPort,
  canWeaponAttackTarget,
  constructWeaponStatus,
  invokeWeaponEffect,
  invokeWeaponMethod,
  selectWeaponMethod,
  selectWeaponTargetDamage,
} from './weapon-calls.js';
import { readWeaponStat } from './weapon-stats.js';

export function getEarthSlamStunChance(item) {
  return item.自定义数据.get('眩晕几率') + (item.强化 ? 0.15 : 0);
}

function readData(scope, key) {
  const data = scope.item.自定义数据;
  const getter = selectWeaponMethod(scope, data, 'get');
  return invokeWeaponMethod(scope, data, getter, [key]);
}

function inBounds(scope, x, y) {
  return (
    x >= 0 &&
    x < callWeaponPort(scope, scope.ports, 'getSize') &&
    y >= 0 &&
    y < callWeaponPort(scope, scope.ports, 'getSize')
  );
}

function createStun(scope, monster) {
  const Status = callWeaponPort(scope, scope.ports, 'getStatusType');
  const status = constructWeaponStatus(
    scope,
    Status,
    ['冻结', '#FFA500', '晕', readData(scope, '眩晕回合'), null, null, monster],
    monster,
  );
  return status;
}

/** Execute the earth-slam area attack with an actor-bound weapon scope. */
export function useEarthSlamHammer(scope, user) {
  const { item, ports } = scope;
  scope.check(user);
  if (item.堆叠数量 <= 0 || readData(scope, '冷却剩余') > 0) return 0;

  const range = readWeaponStat(scope, item, 'getFinalWeaponAttackRange', '最终攻击范围') - 1;
  const affectedCells = [];
  const hitMonsters = new Set();
  let totalDamage = 0;
  for (let dx = -range; dx <= range; dx++) {
    for (let dy = -range; dy <= range; dy++) {
      const x = user.x + dx;
      const y = user.y + dy;
      if (inBounds(scope, x, y)) {
        const lineOfSight = callWeaponPort(scope, ports, 'getLineOfSight');
        if (invokeWeaponEffect(scope, lineOfSight, [user.x, user.y, x, y, range + 1])) {
          affectedCells.push({ x, y });
          const cell = callWeaponPort(scope, ports, 'getDungeon')[y][x];
          if (cell?.关联怪物 && cell.关联怪物.当前生命值 > 0) {
            const monster = cell.关联怪物;
            if (!canWeaponAttackTarget(scope, monster)) continue;
            hitMonsters.add(monster);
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

            if (monster.当前生命值 > 0) {
              const random = callWeaponPort(scope, ports, 'getRandom');
              if (invokeWeaponEffect(scope, random) < getEarthSlamStunChance(item)) {
                createStun(scope, monster);
                const log = callWeaponPort(scope, ports, 'getLog');
                invokeWeaponEffect(scope, log, [`${monster.类型} 被大地猛击锤眩晕了！`, '警告']);
              }
            }
          }
        }
      }
    }
  }

  if (affectedCells.length > 0) {
    affectedCells.forEach((cell) => {
      const timer = callWeaponPort(scope, ports, 'getSetTimeout');
      const distance = Math.abs(cell.x - user.x) + Math.abs(cell.y - user.y);
      invokeWeaponEffect(scope, timer, [
        () => {
          const effect = callWeaponPort(scope, ports, 'getCellEffect');
          invokeWeaponEffect(scope, effect, [[cell], 'A0522D']);
        },
        distance * 50,
      ]);
    });
  }

  const data = item.自定义数据;
  const setDurability = selectWeaponMethod(scope, data, 'set');
  const currentDurability = readData(scope, '耐久');
  const durabilityCost =
    readWeaponStat(scope, item, 'getWeaponDurabilityCost', '耐久消耗') * (hitMonsters.size > 2 ? 1.5 : 1);
  invokeWeaponMethod(scope, data, setDurability, ['耐久', roundDurability(currentDurability - durabilityCost)]);
  scope.check();
  if (readData(scope, '耐久') <= 0) {
    const destroy = callWeaponPort(scope, ports, 'getDestroyItem');
    invokeWeaponEffect(scope, destroy, [item.唯一标识, true]);
    const notify = callWeaponPort(scope, ports, 'getNotify');
    invokeWeaponEffect(scope, notify, [`${item.名称} 已损坏！`, '警告']);
  }
  const cooldownData = item.自定义数据;
  const setCooldown = selectWeaponMethod(scope, cooldownData, 'set');
  invokeWeaponMethod(scope, cooldownData, setCooldown, [
    '冷却剩余',
    readWeaponStat(scope, item, 'getFinalWeaponCooldown', '最终冷却回合'),
  ]);
  scope.check();

  if (hitMonsters.size > 0) {
    const notify = callWeaponPort(scope, ports, 'getNotify');
    invokeWeaponEffect(scope, notify, [
      `${item.名称} 震击了 ${hitMonsters.size} 个目标，共造成 ${totalDamage.toFixed(1)} 点伤害！`,
      '成功',
    ]);
    if (totalDamage > 0) {
      const targets = Array.from(hitMonsters);
      const enchantments = selectWeaponMethod(scope, item, '触发通用附魔');
      invokeWeaponMethod(scope, item, enchantments, [targets]);
    }
  } else {
    const notify = callWeaponPort(scope, ports, 'getNotify');
    invokeWeaponEffect(scope, notify, [`${item.名称} 发动了震击！`, '信息']);
  }

  const refresh = callWeaponPort(scope, ports, 'getRefreshEquipment');
  invokeWeaponEffect(scope, refresh);
  return totalDamage;
}

export function getEarthSlamWeaponMethods() {
  return {
    使用: (scope, _targets, _paths, user) =>
      useEarthSlamHammer(scope, user === undefined ? scope.actor.position : user),
  };
}
