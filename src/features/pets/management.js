import { assertPetItemOwner as assertItemOwner } from './execution-check.js';
import { callPetEffect, callPetEntity } from './calls.js';
import { validatePetEquipmentSlot, canEquipPetItem } from './equipment.js';

/** Deployment changes membership only; position selection and presentation are explicit ports. */
export function togglePetDeployment(pet, { actor, ports: { world, effects } }) {
  assertItemOwner(actor, pet);
  if (pet.是否已放置) {
    const collected = callPetEffect(actor, pet, effects.getCollect(actor), [pet, true]);
    if (collected) {
      const index = actor.activePets.indexOf(pet);
      if (index > -1) actor.activePets.splice(index, 1);
      pet.是否已放置 = false;
      pet.x = null;
      pet.y = null;
      callPetEffect(actor, pet, effects.getNotify(actor), [`已召回 ${pet.名称}`, '成功']);
    } else {
      callPetEffect(actor, pet, effects.getNotify(actor), ['背包已满，无法召回宠物！', '错误']);
    }
  } else {
    const position = callPetEffect(actor, pet, effects.getFindPlacement(actor), [
      actor.position.x,
      actor.position.y,
    ]);
    if (!position) {
      callPetEffect(actor, pet, effects.getNotify(actor), ['周围没有空间放置宠物！', '错误']);
      return;
    }
    if (pet.已装备) {
      actor.equipment.delete(pet.装备槽位);
      pet.已装备 = false;
      pet.装备槽位 = null;
    }
    actor.inventory.delete(pet.唯一标识);
    pet.是否已放置 = true;
    pet.x = position.x;
    pet.y = position.y;
    pet.层数 = world.floor;
    actor.activePets.push(pet);
    callPetEffect(actor, pet, effects.getCloseManagement(actor), [pet]);
    callPetEffect(actor, pet, effects.getNotify(actor), [`${pet.名称} 已放出！`, '成功']);
  }
  callPetEffect(actor, pet, effects.getRefreshInventory(actor));
  callPetEffect(actor, pet, effects.getRefreshEquipment(actor));
}

export function interactWithPet(pet, { actor, ports: { effects } }) {
  assertItemOwner(actor, pet);
  if (!pet.是否已放置) return false;
  const distance = Math.abs(actor.position.x - pet.x) + Math.abs(actor.position.y - pet.y);
  if (distance <= 1) return callPetEntity(actor, pet, pet, effects.getUsePet(actor, pet), []);
  return false;
}

export function equipPetItem(pet, item, slot, { actor, ports: { types, effects } }) {
  assertItemOwner(actor, pet);
  assertItemOwner(actor, item);
  const error = validatePetEquipmentSlot(pet, slot);
  assertItemOwner(actor, pet);
  assertItemOwner(actor, item);
  if (error) {
    callPetEffect(actor, pet, effects.getNotify(actor), [error, '错误']);
    return;
  }
  const compatible = canEquipPetItem(slot, item, types);
  assertItemOwner(actor, pet);
  assertItemOwner(actor, item);
  if (!compatible) {
    callPetEffect(actor, pet, effects.getNotify(actor), ['该物品不能装备到此槽位', '错误']);
    return;
  }
  if (assertItemOwner(actor, pet.自定义数据.get('装备')[slot])) {
    callPetEntity(actor, pet, pet, effects.getUnequipPet(actor, pet), [slot]);
    assertItemOwner(actor, item);
  }
  item.是否隐藏 = true;
  const unequip = effects.getUnequipPlayerSlot(actor);
  assertItemOwner(actor, pet);
  assertItemOwner(actor, item);
  callPetEffect(actor, pet, unequip, [item.装备槽位]);
  assertItemOwner(actor, item);
  pet.自定义数据.get('装备')[slot] = item;
  // A live command supersedes the reference table retained for partial snapshots.
  pet.自定义数据.delete('装备标识');
  callPetEffect(actor, pet, effects.getNotify(actor), [
    `${pet.名称}装备了${callPetEntity(actor, pet, item, effects.getItemName(actor, item), [])}`,
    '成功',
  ]);
  assertItemOwner(actor, item);
  callPetEntity(actor, pet, pet, effects.getRefreshPet(actor, pet), []);
}

export function unequipPetItem(pet, slot, { actor, ports: { effects } }) {
  assertItemOwner(actor, pet);
  const equipment = pet.自定义数据.get('装备');
  if (
    equipment &&
    assertItemOwner(actor, equipment[slot]) &&
    [...actor.inventory.values()].reduce((sum, item) => {
      assertItemOwner(actor, item);
      return sum + (item.是否隐藏 ? 0 : 1);
    }, 0) < actor.inventoryCapacity
  ) {
    const item = equipment[slot];
    assertItemOwner(actor, pet);
    assertItemOwner(actor, item);
    equipment[slot] = null;
    pet.自定义数据.delete('装备标识');
    item.是否隐藏 = false;
    callPetEffect(actor, pet, effects.getNotify(actor), [
      `${pet.名称}卸下了${callPetEntity(actor, pet, item, effects.getItemName(actor, item), [])}`,
      '成功',
    ]);
    assertItemOwner(actor, item);
    pet.自定义数据.set('装备', equipment);
    callPetEntity(actor, pet, pet, effects.getRefreshPet(actor, pet), []);
    callPetEffect(actor, pet, effects.getRefreshInventory(actor));
  } else {
    callPetEffect(actor, pet, effects.getNotify(actor), ['背包已满！', '错误']);
  }
}
