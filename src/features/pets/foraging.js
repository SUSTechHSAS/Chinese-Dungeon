import { assertPetItemOwner as assertItemOwner } from './execution-check.js';
import { callPetEntity, callPetEffect } from './calls.js';
import { petBehaviorDefaults } from './behavior.js';

export function findPetCollectible(pet, { actor, ports }) {
  assertItemOwner(actor, pet);
  if (
    [...actor.inventory.values()].reduce((sum, item) => {
      assertItemOwner(actor, item);
      return sum + (item.是否隐藏 ? 0 : 1);
    }, 0) >=
    actor.inventoryCapacity - 1
  )
    return null;
  const { world, types, behavior = petBehaviorDefaults } = ports;
  let nearest = null,
    minimum = Infinity;
  for (let dy = -behavior.collectionRadius; dy <= behavior.collectionRadius; dy++) {
    for (let dx = -behavior.collectionRadius; dx <= behavior.collectionRadius; dx++) {
      const x = pet.x + dx,
        y = pet.y + dy;
      if (x < 0 || x >= world.size || y < 0 || y >= world.size) continue;
      const item = world.dungeon[y]?.[x]?.关联物品;
      if (
        item?.能否拾起 &&
        !item.是否被丢弃 &&
        (item instanceof types.weapon ||
          item instanceof types.armor ||
          item instanceof types.potion ||
          (item instanceof types.scroll && item.自定义数据.get('已解锁')))
      ) {
        const distance = Math.abs(pet.x - x) + Math.abs(pet.y - y);
        const ownerDistance = Math.abs(actor.position.x - pet.x) + Math.abs(actor.position.y - pet.y);
        if (distance < ownerDistance && distance < minimum) {
          minimum = distance;
          nearest = item;
        }
      }
    }
  }
  return nearest;
}

export function findPetFood(pet, { actor, ports }) {
  assertItemOwner(actor, pet);
  const { world, types, behavior = petBehaviorDefaults } = ports;
  let nearest = null,
    minimum = Infinity;
  for (let dy = -behavior.foodRadius; dy <= behavior.foodRadius; dy++) {
    for (let dx = -behavior.foodRadius; dx <= behavior.foodRadius; dx++) {
      const x = pet.x + dx,
        y = pet.y + dy;
      if (x < 0 || x >= world.size || y < 0 || y >= world.size) continue;
      const item = world.dungeon[y]?.[x]?.关联物品;
      if (item instanceof types.gold || (item && item.是否被丢弃)) {
        const distance = Math.abs(pet.x - x) + Math.abs(pet.y - y);
        if (distance < minimum) {
          minimum = distance;
          nearest = item;
        }
      }
    }
  }
  return nearest;
}

/** Food pursuit can consume this action, or resume normal AI when eating reaches full health. */
export function foragePetFood(pet, { actor, ports }) {
  assertItemOwner(actor, pet);
  const { world, types, effects, behavior = petBehaviorDefaults } = ports;
  const nose = Object.values(pet.自定义数据.get('装备') || {}).find((item) => {
    assertItemOwner(actor, item);
    const matches = item instanceof types.sniffer;
    assertItemOwner(actor, pet);
    assertItemOwner(actor, item);
    return matches;
  });
  const hungry =
    pet.自定义数据.get('当前生命值') / pet.自定义数据.get('最大生命值') < behavior.lowHealthRatio;
  if (!nose || !hungry) return false;
  const food = callPetEntity(actor, pet, pet, effects.getFindFood(actor, pet), []);
  if (!food) return false;
  const distance = Math.abs(pet.x - food.x) + Math.abs(pet.y - food.y);
  if (!(distance <= 1)) {
    callPetEntity(actor, pet, pet, effects.getMove(actor, pet), [food]);
    return true;
  }
  assertItemOwner(actor, food);
  const healing = (food.品质 || 1) * 10 + (food instanceof types.gold ? food.堆叠数量 : 0);
  pet.自定义数据.set(
    '当前生命值',
    Math.min(pet.自定义数据.get('最大生命值'), pet.自定义数据.get('当前生命值') + healing),
  );
  const cell = world.dungeon[food.y][food.x];
  if (cell && cell.关联物品 === food) {
    cell.关联物品 = null;
    cell.类型 = null;
  }
  callPetEffect(actor, pet, effects.getNotify(actor), [
    `${pet.名称} 吃掉了 ${callPetEntity(actor, pet, food, effects.getItemName(actor, food), [])}，恢复了生命！`,
    '成功',
  ]);
  return pet.自定义数据.get('当前生命值') < pet.自定义数据.get('最大生命值');
}

export function collectPetTarget(pet, target, { actor, ports: { world, data, effects } }) {
  assertItemOwner(actor, pet);
  const distance = Math.abs(pet.x - target.x) + Math.abs(pet.y - target.y);
  if (distance <= 1) {
    const item = world.dungeon[target.y][target.x].关联物品;
    if (item !== target || !item.能否拾起) return;
    assertItemOwner(actor, item);
    if (callPetEffect(actor, pet, effects.getCollectItem(actor), [item, true])) {
      assertItemOwner(actor, item);
      world.dungeon[target.y][target.x].关联物品 = null;
      if (world.dungeon[target.y][target.x].类型 === data.cellTypes.物品)
        world.dungeon[target.y][target.x].类型 = null;
      callPetEffect(actor, pet, effects.getNotify(actor), [
        `${pet.名称} 为你捡起了 ${callPetEntity(actor, pet, item, effects.getItemName(actor, item), [])}！`,
        '成功',
      ]);
    }
  } else callPetEntity(actor, pet, pet, effects.getMove(actor, pet), [target]);
}
