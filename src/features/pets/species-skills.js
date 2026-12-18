import { assertPetItemOwner as assertItemOwner } from './execution-check.js';
import { callPetEffect, callPetEntity, constructPetStatus } from './calls.js';
import { mitigatePetOwnerDamage } from './combat.js';

export function throwBambooLeaf(pet, targets, { actor, ports: { effects } }) {
  assertItemOwner(actor, pet);
  if (!targets || targets.length === 0) return;
  const level = pet.自定义数据.get('技能')[0].等级;
  const damage = 1 + level * 3;
  const target = targets[Math.floor(callPetEffect(actor, pet, effects.getRandom(actor)) * targets.length)];
  callPetEntity(actor, pet, target, effects.getDamageMonster(actor, target), [damage, pet]);
  callPetEffect(actor, pet, effects.getLog(actor), [
    `${pet.名称}使用了竹叶飞刀！造成了 ${damage} 点伤害`,
    '成功',
  ]);
}

export function triggerGoldenBell(pet, source, { actor, ports: { types, effects } }) {
  assertItemOwner(actor, pet);
  const level = pet.自定义数据.get('技能')[1].等级;
  const chance = Math.min(0.85, 0.15 + (level - 1) * 0.05);
  if (callPetEffect(actor, pet, effects.getRandom(actor)) < chance && source instanceof types.monster) {
    assertItemOwner(actor, source);
    // v1535 used Math.min(0, …), which zeroed (or negated) the attacker's attack on every proc.
    const reduction = Math.max(0, 0.8 - level * 0.05);
    source.基础攻击力 = Math.floor(source.基础攻击力 * reduction);
    callPetEffect(actor, pet, effects.getLog(actor), [`${pet.名称}触发了金钟罩！`, '成功']);
  }
}

/** Panda rounds down and does not cache the source; DamagePet triggers 被攻击 once with it. */
export function absorbPandaOwnerDamage(pet, amount, source, scope) {
  const {
    actor,
    ports: { effects },
  } = scope;
  assertItemOwner(actor, pet);
  if (pet.自定义数据.get('休眠中')) return amount;
  let damage = mitigatePetOwnerDamage(pet, amount, source, scope);
  const taken = Math.floor(damage * 0.3);
  callPetEntity(actor, pet, pet, effects.getDamagePet(actor, pet), [taken, source]);
  damage -= taken;
  return damage;
}

export function distortSpace(pet, source, { actor, ports: { world, types, data, effects } }) {
  assertItemOwner(actor, pet);
  if (!(source instanceof types.monster)) return;
  const level = pet.自定义数据.get('技能')[0].等级;
  const chance = Math.min(0.85, 0.1 + (level - 1) * 0.05);
  if (callPetEffect(actor, pet, effects.getRandom(actor)) < chance) {
    assertItemOwner(actor, source);
    if (!source.原始位置) {
      source.原始位置 = { x: source?.x, y: source?.y };
      return;
    }
    if (
      source.原始位置 &&
      source.原始位置.x >= 0 &&
      source.原始位置.x < world.size &&
      source.原始位置.y >= 0 &&
      source.原始位置.y < world.size
    ) {
      callPetEntity(actor, pet, source, effects.getRestoreBackground(actor, source), []);
      source.x = source.原始位置.x;
      source.y = source.原始位置.y;
      world.dungeon[source.y][source.x].类型 = data.cellTypes.怪物;
      world.dungeon[source.y][source.x].关联怪物 = source;
      callPetEffect(actor, pet, effects.getNotify(actor), [`${pet.名称}发动了空间扭曲！`, '成功']);
      callPetEffect(actor, pet, effects.getRender(actor));
    }
  }
}

export function controlMonsterMind(pet, targets, scope) {
  const {
    actor,
    ports: { world, types, effects },
  } = scope;
  assertItemOwner(actor, pet);
  if (!targets || targets.length === 0) return;
  const level = pet.自定义数据.get('技能')[1].等级;
  const chance = Math.min(0.85, 0.1 + (level - 1) * 0.05);
  if (callPetEffect(actor, pet, effects.getRandom(actor)) < chance) {
    const target = targets[Math.floor(callPetEffect(actor, pet, effects.getRandom(actor)) * targets.length)];
    if (
      world.monsterStatuses.get(target)?.类型 !== '魅惑' &&
      !(target instanceof types.bombMonster) &&
      !(target instanceof types.archmage)
    ) {
      const duration = 2 + level;
      const Status = scope.getStatusType ? scope.getStatusType() : effects.getStatusType(actor);
      constructPetStatus(actor, pet, Status, ['魅惑', '#8e44ad', '魅', duration, null, null, target]);
      callPetEffect(actor, pet, effects.getLog(actor), [`${pet.名称}控制了${target.类型}!`, '成功']);
    }
  }
}

export function fireArcaneMissile(pet, targets, { actor, ports: { effects } }) {
  assertItemOwner(actor, pet);
  const skill = pet.自定义数据.get('技能')[0];
  if (callPetEffect(actor, pet, effects.getRandom(actor)) < 0.3) {
    const damage = 2 + skill.等级;
    const target = targets[0];
    if (target && target.当前生命值 > 0) {
      callPetEntity(actor, pet, target, effects.getDamageMonster(actor, target), [damage, pet]);
      callPetEffect(actor, pet, effects.getLog(actor), [`${pet.名称}发射了奥术飞弹！`, '成功']);
    }
  }
}

export function siphonMana(pet, source, { actor, ports: { types, settings, effects } }) {
  assertItemOwner(actor, pet);
  const skill = pet.自定义数据.get('技能')[1];
  if (callPetEffect(actor, pet, effects.getRandom(actor)) < 0.4 && source instanceof types.monster) {
    const restored = 5 + skill.等级 * 2;
    actor.attributes.当前能量值 = Math.min(
      100,
      actor.attributes.当前能量值 + (restored / settings.initialEnergy) * 100,
    );
    callPetEffect(actor, pet, effects.getLog(actor), [`${pet.名称}汲取了能量！`, '成功']);
  }
}
