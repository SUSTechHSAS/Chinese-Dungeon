import { assertPetItemOwner as assertItemOwner } from './execution-check.js';
import { callPetEntity, callPetEffect } from './calls.js';
import { petBehaviorDefaults } from './behavior.js';
import { foragePetFood, collectPetTarget } from './foraging.js';

function revealPetTraps(pet, { actor, ports: { world, types, effects } }) {
  const scouts = Object.values(pet.自定义数据.get('装备') || {}).filter((item) => {
    assertItemOwner(actor, item);
    const matches = item instanceof types.scout;
    assertItemOwner(actor, pet);
    assertItemOwner(actor, item);
    return matches;
  });
  if (!scouts.length) return;
  const radius = 2 + (scouts.length - 1);
  let found = false;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const x = pet.x + dx,
        y = pet.y + dy;
      const cell = world.dungeon[y]?.[x];
      if (
        cell &&
        cell.关联物品 &&
        (cell.关联物品 instanceof types.trap || cell.关联物品 instanceof types.invisibleTrap) &&
        cell.关联物品.是否为隐藏物品
      ) {
        const trap = cell.关联物品;
        assertItemOwner(actor, trap);
        trap.是否为隐藏物品 = false;
        trap.自定义数据.set('已触发', true);
        trap.自定义数据.set('已发现', true);
        trap.图标 = trap.自定义数据.get('激活后图标');
        callPetEffect(actor, pet, effects.getCellEffect(actor), [[{ x, y }], '00FFFF']);
        found = true;
      }
    }
  }
  if (found) callPetEffect(actor, pet, effects.getNotify(actor), [`${pet?.名称} 发现了隐藏的陷阱！`, '信息']);
}

export function findPetEnemy(
  pet,
  { actor, ports: { world, types, data, effects, behavior = petBehaviorDefaults } },
) {
  assertItemOwner(actor, pet);
  let minimum = Infinity,
    nearest = null;
  world.monsters.forEach((monster) => {
    if (
      monster.状态 === data.monsterStates.活跃 &&
      monster.当前生命值 > 0 &&
      !(monster instanceof types.rangedTrap) &&
      !(monster instanceof types.patrol) &&
      !(monster instanceof types.skeleton)
    ) {
      const distance = Math.abs(pet.x - monster.x) + Math.abs(pet.y - monster.y);
      if (
        distance < minimum &&
        callPetEffect(actor, pet, effects.getLineOfSight(actor), [
          pet.x,
          pet.y,
          monster.x,
          monster.y,
          behavior.targetSight,
        ])
      ) {
        minimum = distance;
        nearest = monster;
      }
    }
  });
  return nearest;
}

/** A single pet decision, not a world tick; the caller decides which actor/room advances. */
export function runPetAI(pet, scope) {
  const {
    actor,
    ports: { world, effects, behavior = petBehaviorDefaults },
  } = scope;
  assertItemOwner(actor, pet);
  if (pet.自定义数据.get('休眠中') || !pet.是否已放置 || pet.层数 !== world.floor) return;
  const status = actor.petStatuses.get(pet);
  if (status && (status.类型 === '冻结' || status.类型 === '牵制' || status.类型 === '眩晕')) return;
  if (status?.类型 === '失明') {
    const directions = [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ];
    const direction =
      directions[Math.floor(callPetEffect(actor, pet, effects.getRandom(actor)) * directions.length)];
    const x = pet.x + direction[0],
      y = pet.y + direction[1];
    if (callPetEffect(actor, pet, effects.getPositionAvailable(actor), [x, y, false, true]))
      callPetEntity(actor, pet, pet, effects.getMove(actor, pet), [{ x, y }]);
    return;
  }
  if (foragePetFood(pet, scope)) return;
  const weapon = pet.自定义数据.get('装备')?.武器;
  revealPetTraps(pet, scope);
  const distance = Math.abs(pet.x - actor.position.x) + Math.abs(pet.y - actor.position.y);
  if (distance > behavior.returnDistance) pet.回到玩家 = true;
  const item = callPetEntity(actor, pet, pet, effects.getFindCollectible(actor, pet), []);
  if (item && !pet.回到玩家) {
    collectPetTarget(pet, item, scope);
    return;
  }
  const enemy = callPetEntity(actor, pet, pet, effects.getFindEnemy(actor, pet), []);
  if (enemy && !pet.回到玩家) {
    assertItemOwner(actor, weapon);
    const range = weapon?.最终攻击范围 || 1;
    const targetDistance = Math.abs(pet.x - enemy.x) + Math.abs(pet.y - enemy.y);
    if (targetDistance <= range) callPetEntity(actor, pet, pet, effects.getAttack(actor, pet), [[enemy]]);
    else callPetEntity(actor, pet, pet, effects.getMove(actor, pet), [enemy]);
    return;
  }
  if (distance > behavior.followDistance)
    callPetEntity(actor, pet, pet, effects.getMove(actor, pet), [actor.position]);
  else pet.回到玩家 = false;
}
