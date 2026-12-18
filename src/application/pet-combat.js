import { getLocalPlayerItemUse } from './player-item-use.js';
import { createRuntimeDateNowReader } from './runtime-clock.js';

import { getLocalPlayerTargetQuery } from './player-navigation.js';
import { resolveItemDomain } from '../features/items/ownership.js';
import { getLocalActor } from './actor-directory.js';

const localScopes = new WeakMap();

/** Local compatibility only. Independent actors provide their own monster, gear and skill selectors. */
function localPetCombatScope(runtime) {
  if (!localScopes.has(runtime)) {
    const world = {};
    for (const [name, key] of [
      ['dungeon', '地牢'],
      ['animations', '怪物动画状态'],
    ])
      Object.defineProperty(world, name, { get: () => runtime.state.world[key] });
    const types = {};
    for (const [name, key] of [
      ['monster', '怪物'],
      ['smoke', '烟雾'],
      ['retaliationAccessory', '以牙还牙饰品'],
      ['archmage', '大魔法师'],
      ['minotaur', '米诺陶'],
      ['throneGuardian', '王座守护者'],
    ])
      Object.defineProperty(types, name, { get: () => runtime.types[key] });
    const effects = {
      getTargets: (actor) => getLocalPlayerTargetQuery(runtime, actor),
      getUseWeapon: (actor, item) => getLocalPlayerItemUse(runtime, actor, item),
      getDamageMonster: (_actor, monster) => monster.受伤,
      getStraightPath: () => runtime.rules.pathfinding.获取直线路径,
      getCellEffect: () => runtime.rules.effects.计划显示格子特效,
      getLog: () => runtime.rules.notifications.添加日志,
      getNotify: () => runtime.rules.notifications.显示通知,
      getRandom: () => runtime.state.game.prng,
      getNow: () => createRuntimeDateNowReader(runtime),
      getArmorDamage: (_actor, armor) => armor.当被攻击,
      getDamagePet: (_actor, pet) => pet.受伤,
      getRefreshPet: (_actor, pet) => pet.更新宠物管理窗口,
      getPositionAvailable: () => runtime.rules.placement.位置是否可用,
      getCanMove: () => runtime.rules.movement.检查移动可行性,
      getLanding: () => runtime.rules.turns.处理宠物着陆效果,
      getDormancy: (_actor, pet) => pet.进入休眠,
      getTriggerSkills: (_actor, pet) => pet.触发技能,
      getSkillEffect: (_actor, _pet, callbacks, index) => callbacks[index],
    };
    localScopes.set(runtime, { actor: getLocalActor(runtime), ports: { world, types, effects } });
  }
  return localScopes.get(runtime);
}

export function resolvePetCombatContext(pet, runtime) {
  return resolveItemDomain(pet, 'petCombat', () => localPetCombatScope(runtime));
}
