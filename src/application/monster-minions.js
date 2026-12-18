import { createRuntimeDateNowReader } from './runtime-clock.js';

import { getLocalMonsterNavigationPorts } from './monster-navigation.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldWeaponTarget } from './world-actor-targeting.js';

const localPorts = new WeakMap();

/** Local compatibility assembly only; minion rules receive an explicit actor and capabilities. */
export function getLocalMonsterMinionPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const { ports: navigationPorts } = getLocalMonsterNavigationPorts(runtime, actor);
    const world = {};
    for (const [name, key] of [
      ['monsters', '所有怪物'],
      ['monsterAnimations', '怪物动画状态'],
      ['monsterStatuses', '怪物状态表'],
      ['dungeon', '地牢'],
    ])
      Object.defineProperty(world, name, {
        get: () => runtime.state.world[key],
        set: (value) => {
          runtime.state.world[key] = value;
        },
      });
    const data = {};
    for (const [name, key] of [
      ['monsterStates', '怪物状态'],
      ['cellTypes', '单元格类型'],
    ])
      Object.defineProperty(data, name, { get: () => runtime.data[key] });
    const types = {};
    for (const [name, key] of [
      ['monster', '怪物'],
      ['skeletonMinion', '骷髅仆从'],
      ['rangedTrap', '远射陷阱'],
      ['patrolMonster', '巡逻怪物'],
    ])
      Object.defineProperty(types, name, { get: () => runtime.types[key] });
    const effects = {
      getLineOfSight: () => runtime.rules.pathfinding.检查视线,
      getDeepCompare: () => runtime.rules.input.深度比较,
      getStraightPath: () => runtime.rules.pathfinding.获取直线路径,
      getPlanCellEffects: () => runtime.rules.effects.计划显示格子特效,
      getPositionAvailable: () => runtime.rules.placement.位置是否可用,
      getCheckMovement: () => runtime.rules.movement.检查移动可行性,
      getRandom: () => runtime.state.game.prng,
      getNow: () => createRuntimeDateNowReader(runtime),
      getFindPosition: () => runtime.rules.generation.寻找可放置位置,
      getPlaceMonster: () => runtime.rules.placement.放置怪物到单元格,
      getNotify: () => runtime.rules.notifications.显示通知,
      getUpdateEquipment: () => runtime.rules.equipment.更新装备显示,
      getDestroyItem: () => runtime.rules.inventory.处理销毁物品,
    };
    localPorts.set(runtime, {
      actor,
      world,
      data,
      types,
      effects,
      canTarget: (monster) => isWorldWeaponTarget(runtime, monster),
      navigation: {
        getPath: (selectedActor, minion) => {
          if (selectedActor !== actor) throw new TypeError('Minion navigation actor does not match runtime');
          return minion.计算路径;
        },
      },
    });
  }
  return localPorts.get(runtime);
}
