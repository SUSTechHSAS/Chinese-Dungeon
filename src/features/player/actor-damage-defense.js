import { getActiveEquipment } from './equipment-query.js';
import { assertItemOwner, invokeOwnedItem } from '../items/ownership.js';

export function isDamageProtected(actor, source, world, types, effects) {
  if (effects.isInvulnerable(actor)) return true;
  if (world.dungeon[actor.position.y]?.[actor.position.x]?.关联物品 instanceof types.smoke) {
    effects.getLog(actor).call(void 0, '烟雾保护了你！', '成功');
    return true;
  }
  const fireResistance = actor.statuses.some((status) => status.类型 === '抗火');
  return fireResistance && (source === '火焰' || source === '岩浆');
}

export function dodgeDamage(actor, sourceText, effects) {
  if (effects.getRandom(actor).call(void 0) < (actor.attributes.闪避率 || 0)) {
    effects.getFloatingText(actor).call(void 0, '闪避', actor.position.x, actor.position.y, '#4caf50');
    effects.getLog(actor).call(void 0, `你凭借身法闪避了 ${sourceText} 的攻击！`, '成功');
    return true;
  }
  return false;
}

export function healExplosionDamage(actor, damage, source, types, effects) {
  const armor = getActiveEquipment(actor).find((item) => {
    assertItemOwner(actor, item);
    const matches = item instanceof types.pyromaniac;
    assertItemOwner(actor, item);
    return matches;
  });
  // Keep source inspection even without this armor: names can have observable getters.
  const explosion = source === '炸弹' || source instanceof types.bombMonster || source?.名称 === '陨石法杖';
  if (!armor || !explosion) return false;
  assertItemOwner(actor, armor);
  const maximumHealth = 100 + (actor.attributes.最大生命值加成 || 0);
  actor.attributes.当前生命值 = Math.min(
    maximumHealth,
    (actor.attributes.当前生命值 || maximumHealth) + damage,
  );
  invokeOwnedItem(actor, armor, effects.getArmorDefense(actor, armor), [damage, source]);
  effects.getLog(actor).call(void 0, `爆炸治愈了你 ${damage.toFixed(1)} 点生命！`, '成功');
  effects
    .getFloatingText(actor)
    .call(void 0, `+${damage.toFixed(0)}`, actor.position.x, actor.position.y, '#00ff00');
  return true;
}

export function dodgeWithEquipment(actor, sourceText, types, effects) {
  let dodged = false;
  for (const item of getActiveEquipment(actor).filter((entry) => entry != null)) {
    assertItemOwner(actor, item);
    const isArmor = item instanceof types.defenseEquipment;
    assertItemOwner(actor, item);
    if (isArmor) {
      const buffs = item.自定义数据.get('fusedBuffs') || [];
      const dodgeBuff = buffs.find((buff) => buff.type === types.dodgeBuff);
      const dodges = dodgeBuff && effects.getRandom(actor).call(void 0) < dodgeBuff.value;
      assertItemOwner(actor, item);
      if (dodges) {
        dodged = true;
        const log = effects.getLog(actor);
        assertItemOwner(actor, item);
        log.call(
          void 0,
          `通过 ${invokeOwnedItem(actor, item, effects.getItemName(actor, item), [])} 闪避了来自 ${sourceText} 的攻击！`,
          '成功',
        );
        assertItemOwner(actor, item);
        break;
      }
    }
  }
  if (dodged)
    effects.getFloatingText(actor).call(void 0, '闪避', actor.position.x, actor.position.y, '#4caf50');
  return dodged;
}

export function reduceDamage(actor, originalDamage, source, types, effects) {
  let damage = originalDamage;
  let guardianReduction = 0;
  getActiveEquipment(actor)
    .filter((item) => item != null)
    .forEach((item) => {
      assertItemOwner(actor, item);
      const isGuardian = item instanceof types.guardianArmor;
      assertItemOwner(actor, item);
      if (isGuardian) guardianReduction += item.强化 ? 0.1 : 0.05;
    });
  guardianReduction = Math.min(0.85, guardianReduction);
  if (guardianReduction > 0) damage *= 1 - guardianReduction;
  getActiveEquipment(actor)
    .filter((item) => item != null)
    .forEach((item) => {
      if (damage <= 0) return;
      assertItemOwner(actor, item);
      const isPet = item instanceof types.pet;
      assertItemOwner(actor, item);
      if (isPet && !item.自定义数据.get('休眠中')) {
        damage = invokeOwnedItem(actor, item, effects.getPetDefense(actor, item), [damage, source]);
      }
      const isArmor = item instanceof types.defenseEquipment;
      assertItemOwner(actor, item);
      if (isArmor) {
        damage = invokeOwnedItem(actor, item, effects.getArmorDefense(actor, item), [damage, source]);
      }
    });
  damage = Math.max(0, damage - (actor.attributes.防御加成 || 0));
  if (damage <= 0 && originalDamage > 0)
    damage = Math.round(effects.getRandom(actor).call(void 0) * 100) / 100;
  return damage;
}
