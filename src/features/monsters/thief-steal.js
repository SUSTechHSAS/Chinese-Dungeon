import { getActiveEquipment } from '../player/equipment-query.js';
import { countInventoryGold } from '../inventory/currency.js';

function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

function isType(item, Type) {
  return typeof Type === 'function' && item instanceof Type;
}

function stealEquipment(actor, thief, item, ports) {
  invoke(ports.effects.getStealItem, actor, [item]);
  thief.偷到的武器列表.push(item);
  invoke(ports.effects.getNotify, actor, [thief.类型 + ' 偷走了你的 ' + item.获取名称() + '！', '错误']);
  invoke(ports.effects.getLog, actor, [thief.类型 + ' 偷走了 ' + item.获取名称() + '！', '错误']);
  invoke(ports.effects.getRefreshEquipment, actor, []);
  invoke(ports.effects.getRefreshInventory, actor, []);
}

/** Preserve the charm bypass and target-before-base-attack ordering of the entity entry. */
export function attemptThiefAttack(actor, thief, ports, baseAttack) {
  if (!actor) throw new TypeError('Thief attack requires an explicit actor');
  if (invoke(ports.effects.getMonsterStatus, actor, [thief])?.类型 === '魅惑') return baseAttack();

  const target = invoke(ports.effects.getSkillTarget, actor, [thief]);
  const targetCurrent = target && ports.effects.captureTargetActor?.(target.actor);
  const succeeded = baseAttack();
  if (succeeded && target && targetCurrent?.() !== false) {
    const scope = ports.thief.resolveScope(actor, target.actor);
    if (scope) executeThiefSteal(target.actor, thief, scope);
  }
  return succeeded;
}

/** Resolve one successful attack's theft without reading a global/local player. */
export function executeThiefSteal(actor, thief, ports) {
  if (!actor) throw new TypeError('Thief settlement requires an explicit actor');
  const equipment = getActiveEquipment(actor);
  const hasMagnet = equipment.some((item) => isType(item, ports.types.magnet));
  const chanceScale = hasMagnet ? 0.2 : 1;

  if (invoke(ports.effects.getRandom, actor, []) >= thief.偷窃几率 * chanceScale) return false;

  const totalGold = invoke(ports.effects.getGoldTotal, actor, []);
  if (totalGold > 0) {
    const amount = Math.min(
      totalGold,
      Math.floor(invoke(ports.effects.getRandom, actor, []) * (5 + thief.攻击力)) + 1,
    );
    if (invoke(ports.effects.getDeductGold, actor, [amount])) {
      thief.偷到的金币 += amount;
      invoke(ports.effects.getNotify, actor, [thief.类型 + ' 偷走了你的 ' + amount + ' 金币！', '错误']);
      invoke(ports.effects.getLog, actor, [thief.类型 + ' 偷走了 ' + amount + ' 金币！', '错误']);
    }
  }

  const weaponChance = thief.偷窃武器几率 * chanceScale;
  const armorChance = thief.偷窃装备几率 * chanceScale;
  if (invoke(ports.effects.getRandom, actor, []) < weaponChance) {
    const weapons = equipment.filter((item) => item != null && isType(item, ports.types.weapon));
    if (weapons.length > 1) {
      const item = weapons[Math.floor(invoke(ports.effects.getRandom, actor, []) * weapons.length)];
      stealEquipment(actor, thief, item, ports);
    }
  } else if (invoke(ports.effects.getRandom, actor, []) < armorChance) {
    const armor = equipment.filter((item) => item != null && isType(item, ports.types.armor));
    if (armor.length <= 1) return true;
    const item = armor[Math.floor(invoke(ports.effects.getRandom, actor, []) * armor.length)];
    if (item) stealEquipment(actor, thief, item, ports);
  }
  return true;
}

export function getActorGoldTotal(actor, Gold) {
  return countInventoryGold(actor, () => Gold);
}
