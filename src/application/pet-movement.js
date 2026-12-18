import { createRuntimeDateNowReader } from './runtime-clock.js';

import { resolveItemDomain, getItemOwner } from '../features/items/ownership.js';
import { createActorStatusType } from '../features/player/actor-status-effect.js';
import { landPet } from '../features/pets/landing.js';
import { findPetDetourPath } from '../features/pets/navigation-detour.js';
import { getLocalActor } from './actor-directory.js';

const localScopes = new WeakMap();

function localDetour(runtime, world, data, pet, args) {
  const actor = getLocalActor(runtime);
  return findPetDetourPath(
    {
      world: {
        size: world.size,
        dungeon: world.dungeon,
        roomMap: world.roomMap,
        visitedRooms: actor.visitedRooms,
      },
      cellTypes: {
        wall: data.cellTypes.墙壁,
        lockedDoor: data.cellTypes.上锁的门,
        upstairs: data.cellTypes.楼梯上楼,
        downstairs: data.cellTypes.楼梯下楼,
      },
      geometry: { getMoveDirection: runtime.rules.geometry.getMoveDirection },
      portals: { canMoveAdjacent: runtime.rules.portals.快速检查相邻移动 },
      isSolidItem: (x, y) =>
        typeof runtime.types.栅栏 === 'function' &&
        world.dungeon[y]?.[x]?.关联物品 instanceof runtime.types.栅栏,
      placement: {
        isAvailable: (x, y, ...options) =>
          !(actor.position.x === x && actor.position.y === y) &&
          !actor.activePets.some(
            (other) =>
              other !== pet &&
              other.是否已放置 &&
              other.层数 === world.floor &&
              other.x === x &&
              other.y === y,
          ) &&
          runtime.rules.placement.位置是否可用(x, y, ...options),
      },
    },
    ...args,
  );
}

function localPetMovement(runtime) {
  if (!localScopes.has(runtime)) {
    const world = {},
      types = {},
      data = {};
    for (const [name, key] of [
      ['dungeon', '地牢'],
      ['size', '地牢大小'],
      ['floor', '当前层数'],
      ['monsters', '所有怪物'],
      ['animations', '怪物动画状态'],
      ['roomMap', '房间地图'],
    ])
      Object.defineProperty(world, name, { get: () => runtime.state.world[key] });
    for (const [name, key] of [
      ['weapon', '武器类'],
      ['armor', '防御装备类'],
      ['potion', '药水类'],
      ['scroll', '卷轴类'],
      ['gold', '金币'],
      ['sniffer', '嗅探之鼻饰品'],
      ['scout', '陷阱先锋饰品'],
      ['trap', '陷阱基类'],
      ['invisibleTrap', '隐形毒气陷阱'],
      ['rangedTrap', '远射陷阱'],
      ['patrol', '巡逻怪物'],
      ['skeleton', '骷髅仆从'],
      ['teleport', '瞬间移动饰品'],
      ['web', '蛛网'],
      ['net', '渔网陷阱'],
      ['fire', '火焰物品'],
      ['poison', '毒液物品'],
      ['shrub', '灌木丛'],
    ])
      Object.defineProperty(types, name, { get: () => runtime.types[key] });
    for (const [name, key] of [
      ['cellTypes', '单元格类型'],
      ['monsterStates', '怪物状态'],
      ['effectColors', '效果颜色编号映射'],
      ['effectNames', '效果名称编号映射'],
    ])
      Object.defineProperty(data, name, { get: () => runtime.data[key] });
    const effects = {
      getRandom: () => runtime.state.game.prng,
      getNow: () => createRuntimeDateNowReader(runtime),
      getNotify: () => runtime.rules.notifications.显示通知,
      getLog: () => runtime.rules.notifications.添加日志,
      getCellEffect: () => runtime.rules.effects.计划显示格子特效,
      getCollectItem: () => runtime.rules.inventory.尝试收集物品,
      getPositionAvailable: () => runtime.rules.placement.位置是否可用,
      getAdjacentMove: () => runtime.rules.portals.快速检查相邻移动,
      getFindPlacement: () => runtime.rules.generation.寻找可放置位置,
      getRender: () => runtime.rules.renderer.绘制,
      getPath: () => runtime.rules.pathfinding.广度优先搜索路径,
      getDetourPath:
        (_actor, pet) =>
        (...args) =>
          localDetour(runtime, world, data, pet, args),
      getLineOfSight: () => runtime.rules.pathfinding.检查视线,
      getLanding: () => runtime.rules.turns.处理宠物着陆效果,
      getFindCollectible: (_actor, pet) => pet.寻找可拾取物品,
      getFindFood: (_actor, pet) => pet.寻找可食用的物品,
      getFindEnemy: (_actor, pet) => pet.寻找最近怪物目标,
      getMove: (_actor, pet) => pet.移动到,
      getAttack: (_actor, pet) => pet.攻击,
      getTeleport: (_actor, pet) => pet.瞬移到玩家身旁,
      getMovementDistance: (_actor, pet) => pet.移动距离,
      getItemName: (_actor, item) => item.获取名称,
      getStatusType: () => runtime.types.状态效果,
      getRemoveItem: (_actor, item) => item.移除自身,
      getDamagePet: (_actor, pet) => pet.受伤,
      getCollectPotion: (_actor, item) => item.当被收集,
      getWaterEffect: () => runtime.rules.environment.触发药水水域效果,
    };
    localScopes.set(runtime, {
      actor: getLocalActor(runtime),
      ports: { world, types, data, effects },
    });
  }
  return localScopes.get(runtime);
}

export function resolvePetMovementContext(pet, runtime) {
  const scope = resolveItemDomain(pet, 'petMovement', () => localPetMovement(runtime));
  if (!getItemOwner(pet)) return scope;
  if (typeof scope.ports.getStatusType === 'function')
    return { ...scope, getStatusType: scope.ports.getStatusType };
  // Owned landing never accepts an ambient status constructor supplied as a fallback.
  return { ...scope, getStatusType: () => createActorStatusType(scope.actor, scope.ports.status) };
}

export function landLocalPet(runtime, pet, oldX, oldY, x, y) {
  return landPet(pet, oldX, oldY, x, y, resolvePetMovementContext(pet, runtime));
}
