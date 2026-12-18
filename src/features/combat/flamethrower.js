import { roundDurability } from '../items/durability.js';
import { createObservedItemWorkflowScope } from '../items/workflow-scope.js';
import { callWeaponPort, invokeWeaponEffect } from './weapon-calls.js';
import { collectFlamethrowerArea, applyFlamethrowerArea } from './flamethrower-world.js';
import { triggerFlamethrowerEnchantments } from '../enchantments/weapon-fire.js';
import { readWeaponStat } from './weapon-stats.js';

function blockedByWater(scope, user) {
  const cell = callWeaponPort(scope, scope.ports, 'getDungeon')[user.y]?.[user.x];
  scope.check(user);
  if (
    cell &&
    (cell.环境 === callWeaponPort(scope, scope.ports, 'getEnvironmentType', ['水']) ||
      cell.环境 === callWeaponPort(scope, scope.ports, 'getEnvironmentType', ['血水']))
  ) {
    const enhanced = scope.item.强化;
    scope.check();
    if (!enhanced) {
      if (user == callWeaponPort(scope, scope.ports, 'getPlayer')) {
        invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, 'getNotify'), [
          '被水浸湿的喷火枪似乎火力不足了。',
          '错误',
        ]);
      }
      return true;
    }
  }
  return false;
}

function canBeginFlamethrower(scope, targets, user) {
  if (blockedByWater(scope, user)) return false;
  const unavailable = scope.item.堆叠数量 <= 0 || scope.item.自定义数据.get('冷却剩余') > 0;
  scope.check();
  if (unavailable) return false;
  if (callWeaponPort(scope, scope.ports, 'isFireSuppressed')) {
    if (targets) {
      invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, 'getNotify'), [
        '温度过低，武器打不着火了！',
        '警告',
      ]);
    }
    return false;
  }
  return true;
}

/** The extra enhanced cooldown reduction is specific to this weapon, including after destruction. */
function settleFlamethrower(scope) {
  const weapon = scope.item;
  const checked = (value) => {
    scope.check();
    return value;
  };
  weapon.自定义数据.set(
    '耐久',
    checked(
      roundDurability(weapon.自定义数据.get('耐久') - readWeaponStat(scope, weapon, 'getWeaponDurabilityCost', '耐久消耗')),
    ),
  );
  scope.check();
  const broken = weapon.自定义数据.get('耐久') <= 0;
  scope.check();
  if (broken) {
    invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, 'getDestroyItem'), [weapon.唯一标识, true]);
    invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, 'getNotify'), [
      `${weapon.名称} 已损坏！`,
      '警告',
    ]);
  }
  weapon.自定义数据.set(
    '冷却剩余',
    checked(
      Math.max(
        readWeaponStat(scope, weapon, 'getFinalWeaponCooldown', '最终冷却回合') - (weapon.强化 ? 1 : 0),
        0,
      ),
    ),
  );
  scope.check();
}

function showFlameArea(scope, affected) {
  affected.forEach((cell) => {
    invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, 'getCellEffect'), [[cell], 'FFA500']);
  });
  scope.check();
}

function notifyFlamethrower(scope, shot) {
  if (shot.damage > 0) {
    invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, 'getNotify'), [
      `${scope.item.名称} 对 ${shot.targets.size} 个目标造成共 ${shot.damage.toFixed(1)} 点伤害！`,
      '成功',
    ]);
  } else if (shot.affected.length > 0) {
    invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, 'getNotify'), [
      `${scope.item.名称} 喷射了火焰！`,
      '信息',
    ]);
  } else {
    invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, 'getNotify'), [
      `${scope.item.名称} 未能喷射火焰！`,
      '警告',
    ]);
    return false;
  }
  return true;
}

/** Environmental fire is not the base attack pipeline and does not refresh equipment afterward. */
export function useFlamethrower(scope, targets, user = callWeaponPort(scope, scope.ports, 'getPlayer')) {
  const checked = createObservedItemWorkflowScope(scope, [user]);
  if (!canBeginFlamethrower(checked, targets, user)) return 0;
  const attack = readWeaponStat(checked, checked.item, 'getWeaponAttackPower', '攻击力');
  checked.check();
  const shot = { damage: 0, targets: new Set(), affected: [] };
  const range = checked.item.自定义数据.get('火焰范围');
  const x = user.x;
  const y = user.y;
  checked.check();
  if (
    x < 0 ||
    x >= callWeaponPort(checked, checked.ports, 'getSize') ||
    y < 0 ||
    y >= callWeaponPort(checked, checked.ports, 'getSize')
  )
    return;
  const cells = collectFlamethrowerArea(checked, user, range, x, y);
  applyFlamethrowerArea(checked, cells, attack, shot);
  showFlameArea(checked, shot.affected);
  settleFlamethrower(checked);
  if (!notifyFlamethrower(checked, shot)) return 0;
  if (shot.damage > 0) triggerFlamethrowerEnchantments(checked, Array.from(shot.targets));
  checked.check();
  return shot.damage;
}
