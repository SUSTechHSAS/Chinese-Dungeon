import { assertPetItemOwner as assertItemOwner } from './execution-check.js';
import { callPetEffect, callPetEntity } from './calls.js';
import { knockBackDamagedPet } from './combat-knockback.js';

function trigger(pet, timing, extra, actor, effects) {
  return callPetEntity(actor, pet, pet, effects.getTriggerSkills(actor, pet), [timing, extra]);
}

function attackWithWeapon(pet, weapon, targets, actor, effects) {
  const { 怪物: found, 路径: paths } = callPetEffect(actor, pet, effects.getTargets(actor), [
    weapon.自定义数据.get('攻击目标数'),
    weapon.最终攻击范围,
    { x: pet.x, y: pet.y },
  ]);
  assertItemOwner(actor, weapon);
  if (found !== null) {
    const selected = found.filter((monster) => targets.includes(monster));
    if (selected.length > 0) {
      for (const monster of selected) assertItemOwner(actor, monster);
      callPetEntity(actor, pet, weapon, effects.getUseWeapon(actor, weapon), [selected, paths, pet]);
    }
  }
}

function attackWithoutWeapon(pet, targets, actor, effects) {
  let damage = pet.自定义数据.get('基础攻击力');
  if (actor.petStatuses.get(pet)?.类型 === '狂暴') damage += 5;
  targets.forEach((monster) => {
    assertItemOwner(actor, monster);
    if (monster.当前生命值 > 0) {
      callPetEntity(actor, pet, monster, effects.getDamageMonster(actor, monster), [damage, pet]);
      callPetEffect(actor, pet, effects.getCellEffect(actor), [
        callPetEffect(actor, pet, effects.getStraightPath(actor), [pet.x, pet.y, monster.x, monster.y]),
      ]);
    }
  });
  callPetEffect(actor, pet, effects.getLog(actor), [
    `${pet.名称} 攻击了 ${targets.map((monster) => monster.类型).join(', ')}, 造成 ${damage} 点伤害`,
    '信息',
  ]);
}

/** A ready weapon with no matching target does not fall back to the pet's unarmed damage. */
export function attackPet(pet, targets, { actor, ports: { effects } }) {
  assertItemOwner(actor, pet);
  if (pet.自定义数据.get('休眠中') || !pet.是否已放置) return;
  const weapon = pet.自定义数据.get('装备')?.武器;
  assertItemOwner(actor, weapon);
  if (weapon && weapon.堆叠数量 > 0 && (weapon.自定义数据.get('冷却剩余') ?? 0) === 0)
    attackWithWeapon(pet, weapon, targets, actor, effects);
  else attackWithoutWeapon(pet, targets, actor, effects);
  trigger(pet, '攻击', targets, actor, effects);
}

export function onPetOwnerAttack(pet, targets, { actor, ports: { effects } }) {
  assertItemOwner(actor, pet);
  if (pet.自定义数据.get('休眠中')) return;
  trigger(pet, '攻击', targets, actor, effects);
}

/** Shared mitigation, not settlement: species retain their own rounding/source rules. */
export function mitigatePetOwnerDamage(pet, amount, source, { actor, ports: { effects } }) {
  assertItemOwner(actor, pet);
  let damage = amount;
  const armor = pet.自定义数据.get('装备')?.防具;
  assertItemOwner(actor, armor);
  if (armor)
    damage = callPetEntity(actor, pet, armor, effects.getArmorDamage(actor, armor), [damage, source]);
  damage = Math.max(0, damage - pet.自定义数据.get('基础防御力'));
  if (damage <= 0) damage = Math.round(callPetEffect(actor, pet, effects.getRandom(actor)) * 100) / 100;
  return damage;
}

/** Base pet sharing only. Panda's different rule remains a separate override. */
export function absorbPetOwnerDamage(pet, amount, source, scope) {
  const {
    actor,
    ports: { effects },
  } = scope;
  assertItemOwner(actor, pet);
  if (pet.自定义数据.get('休眠中')) return amount;
  pet.伤害来源缓存 = source;
  const damage = mitigatePetOwnerDamage(pet, amount, source, scope);
  const share = 0.3;
  const taken = Math.ceil(damage * share);
  // DamagePet triggers 被攻击 once; v1535 triggered it a second time here.
  callPetEntity(actor, pet, pet, effects.getDamagePet(actor, pet), [taken, source]);
  return damage * (1 - share);
}

function retaliateOnDefeat(pet, source, actor, { types, effects }) {
  const accessories = Object.values(pet.自定义数据.get('装备') || {}).filter((item) => {
    assertItemOwner(actor, item);
    return item instanceof types.retaliationAccessory;
  });
  const attacker = source || pet.伤害来源缓存;
  if (
    accessories.length > 0 &&
    attacker instanceof types.monster &&
    !(attacker instanceof types.archmage) &&
    !(attacker instanceof types.minotaur) &&
    !(attacker instanceof types.throneGuardian)
  ) {
    const damage = pet.自定义数据.get('最大生命值') * 0.8 * accessories.length;
    assertItemOwner(actor, attacker);
    callPetEntity(actor, pet, attacker, effects.getDamageMonster(actor, attacker), [damage, pet]);
    callPetEffect(actor, pet, effects.getNotify(actor), [
      `${pet.名称} 发动了以牙还牙，对 ${attacker.类型} 造成了 ${damage.toFixed(0)} 点伤害！`,
      '警告',
    ]);
  }
  callPetEntity(actor, pet, pet, effects.getDormancy(actor, pet), []);
}

export function damagePet(pet, amount, source, scope) {
  const { actor, ports } = scope;
  const { world, types, effects } = ports;
  assertItemOwner(actor, pet);
  const status = actor.petStatuses.get(pet);
  if ((source === '火焰' || source === '岩浆') && status?.类型 === '抗火') return;
  let health = pet.自定义数据.get('当前生命值');
  if (pet.是否已放置 && world.dungeon[pet.y]?.[pet.x]?.关联物品 instanceof types.smoke) {
    callPetEffect(actor, pet, effects.getLog(actor), [`${pet.名称} 被烟雾保护了！`, '成功']);
    return;
  }
  health = Math.max(0, health - amount);
  pet.自定义数据.set('当前生命值', health);
  callPetEntity(actor, pet, pet, effects.getRefreshPet(actor, pet), []);
  if (source instanceof types.monster && pet.是否已放置) knockBackDamagedPet(pet, source, scope);
  // Use the pre-refresh/landing cached health, even when a callback heals the live pet.
  if (health <= 0) retaliateOnDefeat(pet, source, actor, ports);
  pet.伤害来源缓存 = null;
  trigger(pet, '被攻击', source, actor, effects);
}

/** The legacy receiver is the effect array, not the pet or skill descriptor. */
export function triggerPetSkills(pet, timing, extra, { actor, ports: { effects } }) {
  assertItemOwner(actor, pet);
  const skills = pet.自定义数据.get('技能');
  if (!skills) return;
  skills.forEach((skill) => {
    if (skill.时机 === timing && callPetEffect(actor, pet, effects.getRandom(actor)) > 0.5) {
      const callbacks = pet.技能效果;
      const index = skill.索引;
      callPetEntity(actor, pet, callbacks, effects.getSkillEffect(actor, pet, callbacks, index), [
        pet,
        extra,
      ]);
    }
  });
}
