import { assertPetItemOwner as assertItemOwner } from './execution-check.js';
import { callPetEffect, callPetEntity } from './calls.js';

function countAccessories(pet, actor, getType) {
  const equipment = Object.values(pet.自定义数据.get('装备') || {});
  assertItemOwner(actor, pet);
  return equipment.filter((item) => {
    assertItemOwner(actor, item);
    const matches = item instanceof getType();
    assertItemOwner(actor, pet);
    assertItemOwner(actor, item);
    return matches;
  }).length;
}

export function getPetMovementDistance(pet, { actor, ports: { types } }) {
  assertItemOwner(actor, pet);
  return 1 + countAccessories(pet, actor, () => types.飞毛腿饰品);
}

export function enterPetDormancy(pet, { actor, ports: { effects } }) {
  assertItemOwner(actor, pet);
  pet.自定义数据.set('休眠中', true);
  callPetEffect(actor, pet, effects.getLog(actor), [`${pet.名称} 生命值过低，进入休眠！`, '警告']);
}

export function recoverPetHealth(pet, { actor, ports: { types, effects } }) {
  assertItemOwner(actor, pet);
  if (!pet.自定义数据.get('休眠中')) return;
  let health = pet.自定义数据.get('当前生命值');
  const maximum = pet.自定义数据.get('最大生命值');
  const accelerated = actor.activeScrolls.has(
    Array.from(actor.activeScrolls).find((item) => {
      assertItemOwner(actor, item);
      const matches = item instanceof types.时间卷轴;
      assertItemOwner(actor, pet);
      assertItemOwner(actor, item);
      return matches;
    }),
  );
  const base = pet.自定义数据.get('每移动恢复量');
  const multiplier = 1 + countAccessories(pet, actor, () => types.恢复之心饰品);
  const amount = (accelerated ? base * 2 : base) * multiplier;
  health = Math.min(maximum, health + amount);
  pet.自定义数据.set('当前生命值', health);
  callPetEntity(actor, pet, pet, effects.getRefreshPet(actor, pet), []);
  if (health >= maximum && pet.自定义数据.get('休眠中')) {
    pet.自定义数据.set('休眠中', false);
    callPetEffect(actor, pet, effects.getNotify(actor), [`${pet.名称}已恢复，退出休眠！`, '成功']);
  }
}

/** Base-pet growth only. Species-specific upgrades retain their own rules. */
export function upgradePet(pet, { actor, ports: { effects } }) {
  assertItemOwner(actor, pet);
  const level = pet.自定义数据.get('等级');
  const gold = pet.自定义数据.get('升级所需金币');
  if (pet.自定义数据.get('升级所需经验') <= pet.自定义数据.get('经验值')) {
    const paid = callPetEffect(actor, pet, effects.getDeductGold(actor), [gold]);
    if (paid) {
      pet.自定义数据.set('等级', level + 1);
      const healthGrowth = Math.max(5, Math.floor(20 * Math.pow(0.9, level)));
      pet.自定义数据.set('最大生命值', pet.自定义数据.get('最大生命值') + healthGrowth);
      pet.自定义数据.set('当前生命值', pet.自定义数据.get('最大生命值'));
      const attackGrowth = level % 2 === 0 ? 1 : 0;
      pet.自定义数据.set('基础攻击力', pet.自定义数据.get('基础攻击力') + attackGrowth);
      const defenseGrowth = level % 3 === 0 ? 1 : 0;
      pet.自定义数据.set('基础防御力', pet.自定义数据.get('基础防御力') + defenseGrowth);
      pet.自定义数据.set('升级所需经验', Math.floor(pet.自定义数据.get('升级所需经验') * 1.6));
      pet.自定义数据.set('升级所需金币', Math.floor(pet.自定义数据.get('升级所需金币') * 1.4));
      callPetEffect(actor, pet, effects.getNotify(actor), [
        `${pet.名称}升级成功！生命+${healthGrowth}, 攻+${attackGrowth}, 防+${defenseGrowth}`,
        '成功',
      ]);
      callPetEntity(actor, pet, pet, effects.getRefreshPet(actor, pet), []);
      return true;
    }
    callPetEffect(actor, pet, effects.getNotify(actor), ['金币不足，无法升级！', '错误']);
    return false;
  }
  callPetEffect(actor, pet, effects.getNotify(actor), ['经验不足，无法升级！', '错误']);
  return false;
}

export function grantPetExperience(pet, experience, { actor, ports: { types } }) {
  assertItemOwner(actor, pet);
  const count = countAccessories(pet, actor, () => types.博士之卷饰品);
  // Preserve iterative coercion and the zero-accessory case, not an exponent shortcut.
  for (let index = 0; index < count; index++) experience *= 2;
  const current = pet.自定义数据.get('经验值') + experience;
  pet.自定义数据.set('经验值', current);
}

export function growHorseHealth(pet, { actor, ports: { effects } }) {
  assertItemOwner(actor, pet);
  const maximum = pet.自定义数据.get('最大生命值') || 60;
  const next = maximum + 15;
  pet.自定义数据.set('最大生命值', next);
  pet.自定义数据.set('当前生命值', next);
  callPetEffect(actor, pet, effects.getNotify(actor), [`${pet.名称} 变得更加强壮了！`, '成功']);
}

/** Species wrappers keep their own success returns and optional skill-list checks. */
export function upgradeRandomPetSkill(pet, skills, { actor, ports: { effects } }, refreshSkills = false) {
  assertItemOwner(actor, pet);
  const value = callPetEffect(actor, pet, effects.getRandom(actor));
  const index = Math.floor(value * skills.length);
  skills[index].等级 += 1;
  callPetEffect(actor, pet, effects.getNotify(actor), [
    `${pet.名称}的技能 ${skills[index].名称} 升级了!`,
    '成功',
  ]);
  if (refreshSkills) callPetEffect(actor, pet, effects.getRefreshSkills(actor), [pet]);
}
