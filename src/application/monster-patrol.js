import { runtimeDateNow } from './runtime-clock.js';
import { getLocalMonsterTargetingScope } from './monster-targeting.js';

import {
  attackPatrolMonster,
  initializePatrolDirection,
  movePatrolMonster,
} from '../features/monsters/patrol.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { isMonsterActorTargetable } from './monster-target-lifecycle.js';
import { getLocalActor } from './actor-directory.js';
import { getStatusContext } from '../features/player/actor-status-effect.js';

const localPorts = new WeakMap();
const directionPorts = new WeakMap();

function getDirectionPorts(runtime) {
  if (!directionPorts.has(runtime)) {
    const world = {};
    for (const [name, key] of [
      ['dungeon', '地牢'],
      ['dungeonSize', '地牢大小'],
    ])
      Object.defineProperty(world, name, { get: () => runtime.state.world[key] });

    const data = {};
    for (const [name, key] of [
      ['wall', '墙壁'],
      ['lockedDoor', '上锁的门'],
    ])
      Object.defineProperty(data, name, { get: () => runtime.data.单元格类型[key] });

    directionPorts.set(runtime, {
      world,
      data,
      effects: {
        getRandom: () => runtime.state.game.prng,
        getAdjacentMoveCheck: () => runtime.rules.portals.快速检查相邻移动,
      },
    });
  }
  return directionPorts.get(runtime);
}

function createLocalPorts(runtime) {
  const actor = getLocalActor(runtime);
  const targeting = getLocalMonsterTargetingScope(runtime);
  const world = {};
  for (const [name, key] of [
    ['dungeon', '地牢'],
    ['dungeonSize', '地牢大小'],
    ['monsterStatuses', '怪物状态表'],
    ['currentWeather', '当前天气效果'],
    ['monsterAnimationState', '怪物动画状态'],
  ])
    Object.defineProperty(world, name, { get: () => runtime.state.world[key] });

  const data = {};
  for (const [name, key] of [
    ['wall', '墙壁'],
    ['lockedDoor', '上锁的门'],
    ['monsterCell', '怪物'],
  ])
    Object.defineProperty(data, name, { get: () => runtime.data.单元格类型[key] });

  return {
    actor,
    now: () => runtimeDateNow(runtime),
    world,
    data,
    types: {
      getMonster: () => runtime.types.怪物,
      isSwitch: (item) => item instanceof runtime.types.红蓝开关 || item instanceof runtime.types.绿紫开关,
    },
    effects: {
      getRandom: () => runtime.state.game.prng,
      getAdjacentMoveCheck: () => runtime.rules.portals.快速检查相邻移动,
      getMovementCheck: () => runtime.rules.movement.检查移动可行性,
      getDirectionVector: () => runtime.rules.portals.方向到向量,
      getPlayerDamage: (selectedActor) => {
        if (selectedActor !== actor) throw new TypeError('Patrol damage requires this runtime local actor');
        return runtime.rules.combat.伤害玩家;
      },
      getCellEffects: (selectedActor) => {
        if (selectedActor !== actor) throw new TypeError('Patrol effects require this runtime local actor');
        return runtime.rules.effects.计划显示格子特效;
      },
    },
    target: {
      resolveSkillTarget(selectedActor, monster) {
        if (selectedActor !== actor)
          throw new TypeError('Patrol targeting requires this runtime local actor');
        return resolveMonsterSkillTarget(targeting, monster);
      },
      /** Every player body its charge can hit. */
      bodies(selectedActor) {
        if (selectedActor !== actor)
          throw new TypeError('Patrol targeting requires this runtime local actor');
        return targeting.actors.filter((body) => isMonsterActorTargetable(runtime, body));
      },
    },
    monster: {
      getTryPotion: (monster) => monster.尝试使用药水,
      getTakeDamage(monster) {
        const status = world.monsterStatuses.get(monster);
        const context = getStatusContext(status);
        const select = context?.ports.monsterMovement?.effects.getDamage;
        return select ? select(context.actor, monster, status) : monster.受伤;
      },
      getRandomMove: (monster) => monster.随机移动,
      getHealthBar: (monster) => monster.绘制血条,
      getPositionLegal: (monster) => monster.位置合法,
      getRestoreBackground: (monster) => monster.恢复背景类型,
      getSavePositionType: (monster) => monster.保存新位置类型,
      getTerrainEffects: (monster) => monster.处理地形效果,
      getUse: (item) => item.使用,
    },
  };
}

function getPorts(runtime) {
  if (!localPorts.has(runtime)) localPorts.set(runtime, createLocalPorts(runtime));
  return localPorts.get(runtime);
}

function requireLocalActor(runtime, actor) {
  const ports = getPorts(runtime);
  if (actor !== ports.actor) throw new TypeError('Patrol monster action requires this runtime local actor');
  return ports;
}

export function initializeLocalPatrolDirection(runtime, monster) {
  return initializePatrolDirection(monster, getDirectionPorts(runtime));
}

export function tryLocalPatrolMovement(runtime, actor, monster) {
  return movePatrolMonster(actor, monster, requireLocalActor(runtime, actor));
}

export function tryLocalPatrolAttack(runtime, actor, monster) {
  return attackPatrolMonster(actor, monster, requireLocalActor(runtime, actor));
}
