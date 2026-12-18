import { assertPetItemOwner as assertItemOwner } from './execution-check.js';
import { callPetEntity, callPetEffect, constructPetStatus } from './calls.js';

/** Land the pet and route terrain reactions to that pet and its owned status table. */
export function landPet(pet, oldX, oldY, x, y, scope) {
  const {
    actor,
    ports: { world, types, data, effects },
  } = scope;
  const statusType = () => (scope.getStatusType ? scope.getStatusType() : effects.getStatusType(actor));
  assertItemOwner(actor, pet);
  const cell = world.dungeon[y]?.[x];
  if (cell && cell.关联物品) {
    const item = cell.关联物品;
    assertItemOwner(actor, item);
    if (item instanceof types.web || item instanceof types.net) {
      constructPetStatus(actor, pet, statusType(), [
        '牵制',
        '#FFFFFF',
        '网',
        item.自定义数据.get('牵制回合'),
        null,
        null,
        pet,
      ]);
      callPetEffect(actor, pet, effects.getLog(actor), [`${pet.名称} 被 ${item.名称} 缠住了！`, '警告']);
      callPetEntity(actor, pet, item, effects.getRemoveItem(actor, item), []);
    } else if (item instanceof types.fire) {
      constructPetStatus(actor, pet, statusType(), [
        '火焰',
        data.effectColors[data.effectNames.火焰],
        '火',
        item.自定义数据.get('火焰持续'),
        null,
        null,
        pet,
        item.自定义数据.get('火焰强度'),
      ]);
      callPetEffect(actor, pet, effects.getLog(actor), [`${pet.名称} 踩到了火焰，着火了！`, '警告']);
    } else if (item instanceof types.poison) {
      constructPetStatus(actor, pet, statusType(), [
        '中毒',
        data.effectColors[data.effectNames.中毒],
        '☠️',
        item.自定义数据.get('中毒持续'),
        null,
        null,
        pet,
        item.自定义数据.get('中毒强度'),
      ]);
      callPetEffect(actor, pet, effects.getLog(actor), [`${pet.名称} 踩到了毒液，中毒了！`, '警告']);
    } else if (item instanceof types.potion && item.是否被丢弃) {
      callPetEntity(actor, pet, item, effects.getCollectPotion(actor, item), [pet]);
    } else if (
      typeof types.shrub === 'function' &&
      item instanceof types.shrub &&
      !item.能否拾起 &&
      (oldX !== x || oldY !== y) &&
      pet.自定义数据.get('当前生命值') > 0
    ) {
      callPetEntity(actor, pet, pet, effects.getDamagePet(actor, pet), [
        item.自定义数据.get('伤害'),
        item.名称,
      ]);
      callPetEffect(actor, pet, effects.getLog(actor), [`${pet.名称} 被灌木丛划伤了！`, '警告']);
    }
  }
  assertItemOwner(actor, pet);
  callPetEffect(actor, pet, effects.getWaterEffect(actor), [pet, cell]);
}
