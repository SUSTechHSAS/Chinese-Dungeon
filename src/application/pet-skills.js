import { createRuntimeDateNowReader } from './runtime-clock.js';

import { resolveItemDomain, getItemOwner } from '../features/items/ownership.js';
import { createActorStatusType } from '../features/player/actor-status-effect.js';
import { getLocalActor } from './actor-directory.js';

const localScopes = new WeakMap();

/** Local compatibility boundary; species logic consumes actor-scoped operations. */
function localPetSkills(runtime) {
  if (!localScopes.has(runtime)) {
    const world = {},
      types = {},
      data = {};
    for (const [name, key] of [
      ['dungeon', '地牢'],
      ['size', '地牢大小'],
      ['monsters', '所有怪物'],
      ['monsterStatuses', '怪物状态表'],
      ['animations', '怪物动画状态'],
    ])
      Object.defineProperty(world, name, { get: () => runtime.state.world[key] });
    for (const [name, key] of [
      ['monster', '怪物'],
      ['bombMonster', '炸弹怪物'],
      ['archmage', '大魔法师'],
    ])
      Object.defineProperty(types, name, { get: () => runtime.types[key] });
    for (const [name, key] of [
      ['cellTypes', '单元格类型'],
      ['monsterStates', '怪物状态'],
      ['effectColors', '效果颜色编号映射'],
      ['effectNames', '效果名称编号映射'],
    ])
      Object.defineProperty(data, name, { get: () => runtime.data[key] });
    const settings = {
      get initialEnergy() {
        return runtime.state.game.自定义全局设置.初始能量值;
      },
    };
    const effects = {
      getRandom: () => runtime.state.game.prng,
      getNow: () => createRuntimeDateNowReader(runtime),
      getSchedule: () => runtime.platform.setTimeout,
      getDamageMonster: (_actor, monster) => monster.受伤,
      getFindEnemy: (_actor, pet) => pet.寻找最近怪物目标,
      getStraightPath: () => runtime.rules.pathfinding.获取直线路径,
      getLineOfSight: () => runtime.rules.pathfinding.检查视线,
      getCellEffect: () => runtime.rules.effects.计划显示格子特效,
      getLog: () => runtime.rules.notifications.添加日志,
      getNotify: () => runtime.rules.notifications.显示通知,
      getRender: () => runtime.rules.renderer.绘制,
      getStatusType: () => runtime.types.状态效果,
      getKnockback: (_actor, monster) => monster.计算最大甩飞位置,
      getRestoreBackground: (_actor, monster) => monster.恢复背景类型,
      getSavePosition: (_actor, monster) => monster.保存新位置类型,
      getTerrainEffect: (_actor, monster) => monster.处理地形效果,
    };
    localScopes.set(runtime, {
      actor: getLocalActor(runtime),
      ports: { world, types, data, settings, effects },
    });
  }
  return localScopes.get(runtime);
}

export function resolvePetSkillContext(pet, runtime) {
  const scope = resolveItemDomain(pet, 'petSkills', () => localPetSkills(runtime));
  if (!getItemOwner(pet)) return scope;
  if (typeof scope.ports.getStatusType === 'function')
    return { ...scope, getStatusType: scope.ports.getStatusType };
  return {
    ...scope,
    getStatusType: () => {
      if (!scope.ports.status) throw new TypeError('Missing owned pet skill status domain');
      return createActorStatusType(scope.actor, scope.ports.status);
    },
  };
}
