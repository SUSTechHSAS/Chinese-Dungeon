import { createObservedItemWorkflowScope } from '../items/workflow-scope.js';
import { readWeaponStat } from './weapon-stats.js';
import {
  canPullMonsterTo,
  hasGravityFootprint,
  movePulledMonster,
  resolveGravityTarget,
} from './gravity-pull.js';
import {
  callWeaponPort,
  invokeWeaponEffect,
  invokeWeaponMethod,
  selectWeaponMethod,
} from './weapon-calls.js';

function schedule(scope, callback, delay, dungeon) {
  const timer = callWeaponPort(scope, scope.ports, 'getSetTimeout');
  return invokeWeaponEffect(scope, timer, [
    () => {
      if (callWeaponPort(scope, scope.ports, 'getDungeon') !== dungeon) return;
      return callback();
    },
    delay,
  ]);
}

function readData(scope, weapon, key) {
  const data = weapon.自定义数据;
  const getter = selectWeaponMethod(scope, data, 'get');
  return invokeWeaponMethod(scope, data, getter, [key]);
}

function writeData(scope, weapon, key, valueFactory) {
  const data = weapon.自定义数据;
  const setter = selectWeaponMethod(scope, data, 'set');
  const value = valueFactory();
  return invokeWeaponMethod(scope, data, setter, [key, value]);
}

function inBounds(scope, x, y) {
  return (
    x >= 0 &&
    x < callWeaponPort(scope, scope.ports, 'getSize') &&
    y >= 0 &&
    y < callWeaponPort(scope, scope.ports, 'getSize')
  );
}

function settleGravityHammer(scope, pulledCount) {
  const { item: weapon, ports } = scope;
  const costMultiplier = pulledCount > 0 ? 1.2 : 1;
  writeData(scope, weapon, '耐久', () =>
    (
      readData(scope, weapon, '耐久') -
      readWeaponStat(scope, weapon, 'getWeaponDurabilityCost', '耐久消耗') * costMultiplier
    ).toFixed(1),
  );
  scope.check();
  if (readData(scope, weapon, '耐久') <= 0) {
    const destroy = callWeaponPort(scope, ports, 'getDestroyItem');
    const id = weapon.唯一标识;
    invokeWeaponEffect(scope, destroy, [id, true]);
    const notify = callWeaponPort(scope, ports, 'getNotify');
    const message = `${weapon.名称} 已损坏！`;
    invokeWeaponEffect(scope, notify, [message, '警告']);
  }
  writeData(scope, weapon, '冷却剩余', () =>
    readWeaponStat(scope, weapon, 'getFinalWeaponCooldown', '最终冷却回合'),
  );
  scope.check();
}

/** Pull nearby active monsters, then resolve delayed line-of-sight area damage. */
export function useGravityHammer(scope, _targets, user = callWeaponPort(scope, scope.ports, 'getPlayer')) {
  scope = createObservedItemWorkflowScope(scope, [user]);
  const { item: weapon, ports } = scope;
  scope.check(user);
  if (weapon.堆叠数量 <= 0 || readData(scope, weapon, '冷却剩余') > 0) return 0;

  const dungeon = callWeaponPort(scope, ports, 'getDungeon');
  const pullRange = readWeaponStat(scope, weapon, 'getFinalWeaponAttackRange', '最终攻击范围');
  const damageRange = readData(scope, weapon, '伤害范围');
  const pulledMonsters = new Set();
  const pullVisualPaths = [];
  const seenFootprints = new Set();

  for (let dx = -pullRange; dx <= pullRange; dx++) {
    for (let dy = -pullRange; dy <= pullRange; dy++) {
      const x = user.x + dx;
      const y = user.y + dy;

      if (inBounds(scope, x, y)) {
        const cell = callWeaponPort(scope, ports, 'getDungeon')[y][x];
        const monster = resolveGravityTarget(scope, cell?.关联怪物);
        const multiCell = hasGravityFootprint(monster);
        if (multiCell && seenFootprints.has(monster)) continue;
        if (multiCell) seenFootprints.add(monster);
        if (
          monster &&
          monster.当前生命值 > 0 &&
          monster.状态 === callWeaponPort(scope, ports, 'getActiveMonsterState')
        ) {
          scope.observe(monster);
          let destinationX = user.x;
          let destinationY = user.y;
          let nearestDistance = Infinity;
          let foundDestination = false;
          let movementPath = null;

          for (let dx2 = -1; dx2 <= 1; dx2++) {
            for (let dy2 = -1; dy2 <= 1; dy2++) {
              if (dx2 === 0 && dy2 === 0) continue;
              const targetX = user.x + dx2;
              const targetY = user.y + dy2;
              if (
                inBounds(scope, targetX, targetY) &&
                canPullMonsterTo(scope, monster, targetX, targetY, user) &&
                invokeWeaponEffect(
                  scope,
                  callWeaponPort(scope, ports, 'getLineOfSight', [], monster),
                  [monster.x, monster.y, targetX, targetY, pullRange + 2],
                  monster,
                )
              ) {
                const distance = Math.abs(targetX - monster.x) + Math.abs(targetY - monster.y);
                if (distance < nearestDistance) {
                  const path = invokeWeaponEffect(
                    scope,
                    callWeaponPort(scope, ports, 'getGridPath', [], monster),
                    [monster.x, monster.y, targetX, targetY, pullRange + 2, true],
                    monster,
                  );
                  if (
                    path &&
                    path.length > 1 &&
                    (!multiCell ||
                      path.slice(1).every((cell) => canPullMonsterTo(scope, monster, cell.x, cell.y, user)))
                  ) {
                    nearestDistance = distance;
                    destinationX = targetX;
                    destinationY = targetY;
                    movementPath = path;
                    foundDestination = true;
                  }
                }
              }
            }
          }

          if (foundDestination && !(monster.x === destinationX && monster.y === destinationY)) {
            const alreadyPulled = pulledMonsters.has(monster);
            pulledMonsters.add(monster);
            pullVisualPaths.push(movementPath.slice(1));
            if (movePulledMonster(scope, monster, destinationX, destinationY) === false) {
              if (!alreadyPulled) pulledMonsters.delete(monster);
              pullVisualPaths.pop();
            }
          }
        }
      }
    }
  }

  if (pullVisualPaths.length <= 0) return 0;

  pullVisualPaths.forEach((path, index) => {
    schedule(
      scope,
      () => {
        const effect = callWeaponPort(scope, ports, 'getCellEffect');
        invokeWeaponEffect(scope, effect, [path.slice().reverse(), '9400D3']);
      },
      index * 50,
      dungeon,
    );
  });

  let totalEffectiveDamage = 0;
  const hitMonsters = new Set();
  const damageCells = [];
  // The slam lands where the hammer was swung. v1535 re-read the user's position when the delayed
  // damage ran, so a pet wielder recalled or killed in between had x/y null and the line-of-sight
  // search indexed dungeon[y][null] (bugfix audit gravity-hammer-origin).
  const origin = { x: user.x, y: user.y };

  schedule(
    scope,
    () => {
      for (let dx = -damageRange; dx <= damageRange; dx++) {
        for (let dy = -damageRange; dy <= damageRange; dy++) {
          const damageX = origin.x + dx;
          const damageY = origin.y + dy;
          if (inBounds(scope, damageX, damageY)) {
            if (
              invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getLineOfSight'), [
                origin.x,
                origin.y,
                damageX,
                damageY,
                damageRange + 1,
              ])
            ) {
              damageCells.push({ x: damageX, y: damageY });
              const cell = callWeaponPort(scope, ports, 'getDungeon')[damageY][damageX];
              const monster = resolveGravityTarget(scope, cell?.关联怪物);
              if (monster && monster.当前生命值 > 0) {
                if (!hitMonsters.has(monster)) {
                  hitMonsters.add(monster);
                  const healthBefore = monster.当前生命值;
                  const damage = callWeaponPort(scope, ports, 'getTargetDamage', [monster], monster);
                  invokeWeaponMethod(
                    scope,
                    monster,
                    damage,
                    [readWeaponStat(scope, weapon, 'getWeaponAttackPower', '攻击力'), '玩家'],
                    monster,
                  );
                  const actualDamage = healthBefore - monster.当前生命值;
                  if (actualDamage > 0) totalEffectiveDamage += actualDamage;
                }
              }
            }
          }
        }
      }
      schedule(
        scope,
        () => {
          const effect = callWeaponPort(scope, ports, 'getCellEffect');
          invokeWeaponEffect(scope, effect, [damageCells, 'FFA500', 0]);
        },
        pullVisualPaths[0].length * 50,
        dungeon,
      );

      settleGravityHammer(scope, pulledMonsters.size);

      if (pulledMonsters.size > 0 || hitMonsters.size > 0) {
        let message = `${weapon.名称} 发动！`;
        if (pulledMonsters.size > 0) message += ` 拉近了 ${pulledMonsters.size} 个目标。`;
        if (hitMonsters.size > 0)
          message += ` 震击了 ${hitMonsters.size} 个目标，共造成 ${totalEffectiveDamage.toFixed(1)} 点伤害！`;
        const notify = callWeaponPort(scope, ports, 'getNotify');
        invokeWeaponEffect(scope, notify, [message, '成功']);

        const affectedMonsters = Array.from(new Set([...pulledMonsters, ...hitMonsters]));
        if (totalEffectiveDamage > 0) {
          const enchantments = selectWeaponMethod(scope, weapon, '触发通用附魔');
          invokeWeaponMethod(scope, weapon, enchantments, [affectedMonsters]);
        }
      } else {
        const notify = callWeaponPort(scope, ports, 'getNotify');
        invokeWeaponEffect(scope, notify, [`${weapon.名称} 发动了，但未影响任何目标。`, '信息']);
      }

      invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRefreshEquipment'));
      invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getDraw'));
    },
    pullVisualPaths.length * 50 + 100,
    dungeon,
  );

  return 1;
}
