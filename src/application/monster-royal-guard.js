import { runtimeDateNow } from './runtime-clock.js';

import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { resolvePetCombatContext } from './pet-combat.js';
import { getLocalActor } from './actor-directory.js';
import { captureMonsterActorTarget } from './monster-target-lifecycle.js';
import { isWorldActorPetPresent } from './world-actor-presence.js';

const localPorts = new WeakMap();

/** Local compatibility assembly for the royal-guard rules. */
export function getLocalMonsterRoyalGuardPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const targeting = getLocalMonsterTargetingScope(runtime);
    const world = {};
    for (const [name, key] of [
      ['monsters', '所有怪物'],
      ['dungeon', '地牢'],
      ['monsterAnimations', '怪物动画状态'],
      ['monsterPool', '怪物池'],
    ])
      Object.defineProperty(world, name, {
        get: () => runtime.state.world[key],
        set: (value) => {
          runtime.state.world[key] = value;
        },
      });
    Object.defineProperty(world, 'currentFloor', {
      get: () => runtime.state.world.当前层数,
    });
    const data = {};
    for (const [name, key] of [
      ['monsterStates', '怪物状态'],
      ['cellTypes', '单元格类型'],
    ])
      Object.defineProperty(data, name, { get: () => runtime.data[key] });
    const types = {};
    for (const [name, key] of [
      ['throneGuardian', '王座守护者'],
      ['pet', '宠物'],
    ])
      Object.defineProperty(types, name, { get: () => runtime.types[key] });
    const effects = {
      getRandom: () => runtime.state.game.prng,
      getStraightPath: () => runtime.rules.pathfinding.获取直线路径,
      getPositionAvailable: () => runtime.rules.placement.位置是否可用,
      getPlanCellEffects: () => runtime.rules.effects.计划显示格子特效,
      getDamageActor: () => runtime.rules.combat.伤害玩家,
      getFindPosition: () => runtime.rules.generation.寻找可放置位置,
      getPlaceMonster: () => runtime.rules.placement.放置怪物到单元格,
      getDamagePet: (selectedActor, pet) => {
        const scope = resolvePetCombatContext(pet, runtime);
        if (scope.actor !== selectedActor)
          throw new TypeError('Royal guard pet owner does not match target actor');
        return pet.受伤;
      },
      getNotify: () => runtime.rules.notifications.显示通知,
      getLog: () => runtime.rules.notifications.添加日志,
      // Selectors return the callable; returning the timestamp itself made every slash throw.
      getNow: () => () => runtimeDateNow(runtime),
    };
    localPorts.set(runtime, {
      actor,
      world,
      data,
      types,
      effects,
      targeting: {
        captureActor: (target) => captureMonsterActorTarget(runtime, target),
        isPetCurrent: (owner, pet) => isWorldActorPetPresent(runtime, owner, pet),
        resolve: (selectedActor, monster) => {
          if (selectedActor !== actor) throw new TypeError('Royal guard actor does not match runtime');
          return resolveMonsterSkillTarget(targeting, monster);
        },
      },
    });
  }
  return localPorts.get(runtime);
}
