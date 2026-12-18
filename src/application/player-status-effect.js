import { createActorStatusType } from '../features/player/actor-status-effect.js';
import { getLocalMonsterStatusPorts } from './monster-status.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { shouldTickWorldSurvivalSource } from './world-survival-stone.js';

/**
 * Private single-player compatibility boundary. Old source/entity methods may
 * themselves close over the local player; other actors must provide their own
 * effects selectors to ActorStatusEffect, not reuse this adapter.
 */
export function getLocalStatusEffectPorts(runtime) {
  const world = {};
  for (const [name, key] of [
    ['dungeon', '地牢'],
    ['monsterStatuses', '怪物状态表'],
  ]) {
    Object.defineProperty(world, name, { get: () => runtime.state.world[key] });
  }
  const types = {};
  for (const [name, key] of [
    ['pet', '宠物'],
    ['monster', '怪物'],
    ['fireItem', '火焰物品'],
  ]) {
    Object.defineProperty(types, name, { get: () => runtime.types[key] });
  }
  const data = {};
  for (const [name, key] of [
    ['environments', '环境类型'],
    ['materials', '材质'],
  ]) {
    Object.defineProperty(data, name, { get: () => runtime.data[key] });
  }
  const effects = {
    captureActorLifetime: (actor) => {
      const directory = runtime.players;
      return () =>
        runtime.players === directory && (actor === getLocalActor(runtime) || isWorldActor(runtime, actor));
    },
    getDamage: () => runtime.rules.combat.伤害玩家,
    getLog: () => runtime.rules.notifications.添加日志,
    getNotify: () => runtime.rules.notifications.显示通知,
    getRandom: () => runtime.state.game.prng,
    getPlaceItem: () => runtime.rules.placement.放置物品到单元格,
    getDestroyItem: () => runtime.rules.inventory.处理销毁物品,
    getBurnWoodenScrolls: () => runtime.rules.environment.处理燃烧木质卷轴,
    getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
    getProgressType: () => runtime.types.进度条元素,
    getApplySource: (_actor, source) => source.应用效果,
    getRemoveSource: (_actor, source) => source.移除效果,
    getRemoveStatus: (_actor, status) => status.移除状态,
    getTickStatus: (_actor, status) => status.更新状态,
    getReceiveStatus: (_actor, entity) => entity.获得效果,
    getEntityDamage: (_actor, entity) => entity.受伤,
    getItemName: (_actor, item) => item.获取名称,
    getUpdateCountdown: (_actor, item) => item.更新倒计时,
    getRefreshPet: (_actor, pet) => pet.更新宠物管理窗口,
    getUpdateProgress: (_actor, progress) => progress.更新,
    getDestroyProgress: (_actor, progress) => progress.销毁,
  };
  return {
    world,
    types,
    data,
    effects,
    shouldTickEntity: (entity) => shouldTickWorldSurvivalSource(runtime, entity),
    monsterMovement: getLocalMonsterStatusPorts(runtime),
  };
}

export function createLocalStatusEffectType(runtime) {
  const ports = getLocalStatusEffectPorts(runtime);
  return createActorStatusType(getLocalActor(runtime), ports);
}
