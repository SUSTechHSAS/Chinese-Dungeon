import { assertItemOwner } from '../items/ownership.js';
import { getWeaponStatusType } from './weapon-domain.js';
import { settleWeaponUse } from './weapon-usage.js';
import { readWeaponStat, weaponSettlementOptions } from './weapon-stats.js';
import { invokeWeaponMethod, selectWeaponMethod } from './weapon-calls.js';

/** This weapon hits only the first target; pathfinding is visual, not an attack gate. */
export function usePoisonDagger(weapon, targets, user, scope) {
  const { actor } = scope;
  assertItemOwner(actor, weapon);
  const { ports } = scope;
  if (weapon.堆叠数量 <= 0 || weapon.自定义数据.get('冷却剩余') > 0 || !(targets?.length > 0)) return 0;
  const target = targets[0];
  if (!target || target.当前生命值 <= 0) return 0;

  let effectiveDamage = 0;
  const before = target.当前生命值;
  const receiveDamage = ports.getTargetDamage(target);
  assertItemOwner(actor, weapon);
  const damage = readWeaponStat(scope, weapon, 'getWeaponAttackPower', '攻击力');
  assertItemOwner(actor, weapon);
  Reflect.apply(receiveDamage, target, [damage, '玩家']);
  assertItemOwner(actor, weapon);
  const actualDamage = before - target.当前生命值;
  if (actualDamage > 0) effectiveDamage += actualDamage;

  // Poison applies to a surviving target even when the direct hit dealt no damage.
  if (target.当前生命值 > 0) {
    new (getWeaponStatusType(weapon, scope))(
      '中毒',
      ports.getEffectColor('中毒'),
      '☠️',
      weapon.自定义数据.get('中毒持续时间'),
      null,
      null,
      target,
      weapon.自定义数据.get('中毒强度'),
    );
    assertItemOwner(actor, weapon);
    const log = ports.getLog();
    assertItemOwner(actor, weapon);
    log.call(void 0, `${target.类型} 中毒了！`, '警告');
    assertItemOwner(actor, weapon);
  }

  const findPath = ports.getGridPath();
  assertItemOwner(actor, weapon);
  const path = findPath.call(
    void 0,
    user.x,
    user.y,
    target.x,
    target.y,
    readWeaponStat(scope, weapon, 'getFinalWeaponAttackRange', '最终攻击范围'),
    true,
  );
  assertItemOwner(actor, weapon);
  if (path && path.length > 1) {
    const showEffect = ports.getCellEffect();
    assertItemOwner(actor, weapon);
    showEffect.call(void 0, path.slice(1), '008000');
    assertItemOwner(actor, weapon);
  }
  settleWeaponUse(
    weapon,
    ports.getDestroyItem,
    ports.getNotify,
    actor,
    weaponSettlementOptions(scope, weapon),
  );
  assertItemOwner(actor, weapon);

  let message = `${weapon.名称} 造成 ${effectiveDamage.toFixed(1)} 点伤害`;
  if (target.当前生命值 > 0 && ports.getMonsterStatuses().get(target)?.类型 === '中毒') {
    message += ' 并附加了中毒效果！';
  } else message += '！';
  const notify = ports.getNotify();
  assertItemOwner(actor, weapon);
  notify.call(void 0, message, '成功');
  assertItemOwner(actor, weapon);
  if (effectiveDamage > 0) {
    const enchantments = selectWeaponMethod(scope, weapon, '触发通用附魔');
    invokeWeaponMethod(scope, weapon, enchantments, [[target]]);
  }
  const refreshEquipment = ports.getRefreshEquipment();
  assertItemOwner(actor, weapon);
  refreshEquipment.call(void 0);
  assertItemOwner(actor, weapon);
  return effectiveDamage;
}
