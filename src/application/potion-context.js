import { createActorStatusType } from '../features/player/actor-status-effect.js';
import { isPlayerContext } from '../features/player/context.js';
import { getItemOwner, resolveItemDomain } from '../features/items/ownership.js';
import { resolvePotionScope } from '../features/items/potion-context.js';
import { getLocalActor } from './actor-directory.js';
import { potionScopeFor } from './actor-rules.js';
import { shouldTickWorldSurvivalSource } from './world-survival-stone.js';

const localScopes = new WeakMap();
const explicitLocalScopes = new WeakMap();

function createLocalScope(runtime) {
  const world = {};
  for (const [name, key] of [
    ['dungeon', '地牢'],
    ['monsters', '所有怪物'],
    ['monsterStatuses', '怪物状态表'],
  ]) {
    Object.defineProperty(world, name, {
      get: () => runtime.state.world[key],
      set: (value) => {
        runtime.state.world[key] = value;
      },
    });
  }
  const types = {};
  for (const [name, key] of [
    ['pet', '宠物'],
    ['monster', '怪物'],
    ['thief', '盗贼怪物'],
    ['coin', '金币'],
    ['corrosionMonster', '腐蚀怪物'],
  ]) {
    Object.defineProperty(types, name, { get: () => runtime.types[key] });
  }
  const data = {};
  for (const [name, key] of [
    ['effectNames', '效果名称编号映射'],
    ['effectColors', '效果颜色编号映射'],
    ['monsterStates', '怪物状态'],
    ['materials', '材质'],
  ]) {
    Object.defineProperty(data, name, { get: () => runtime.data[key] });
  }
  Object.defineProperty(data, 'icons', { get: () => runtime.state.render.图标映射 });
  Object.defineProperty(data, 'initialEnergy', {
    get: () => runtime.state.game.自定义全局设置.初始能量值,
  });
  const effects = {
    getNotify: () => runtime.rules.notifications.显示通知,
    getLog: () => runtime.rules.notifications.添加日志,
    getDraw: () => runtime.rules.renderer.绘制,
    getRandom: () => runtime.state.game.prng,
    getDestroy: () => runtime.rules.inventory.处理销毁物品,
    getCollect: () => runtime.rules.inventory.尝试收集物品,
    getPlaceItem: () => runtime.rules.placement.放置物品到单元格,
    getPlaceMonster: () => runtime.rules.placement.放置怪物到单元格,
    getCellEffect: () => runtime.rules.effects.计划显示格子特效,
    getRefreshInventory: () => runtime.rules.inventory.更新背包显示,
    getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
    getEntityDamage: (_actor, entity) => entity.受伤,
    getRefreshPet: (_actor, pet) => pet.更新宠物管理窗口,
    getRestoreBackground: (_actor, entity) => entity.恢复背景类型,
    getItemName: (_actor, item) => item.获取名称,
  };
  return {
    actor: getLocalActor(runtime),
    ports: { world, types, data, effects },
    getStatusType: () => runtime.types.状态效果,
    bindSource: (source) => source,
    owned: false,
  };
}

function assertLocalActor(runtime, actor) {
  if (!isPlayerContext(actor)) throw new TypeError('Potion operation requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Potion operation requires this runtime local actor');
}

function createStatusPorts(runtime, actor, assertActor) {
  const world = {};
  for (const [name, key] of [
    ['dungeon', '地牢'],
    ['monsterStatuses', '怪物状态表'],
  ])
    Object.defineProperty(world, name, { get: () => runtime.state.world[key] });
  const types = {};
  for (const [name, key] of [
    ['pet', '宠物'],
    ['monster', '怪物'],
    ['fireItem', '火焰物品'],
  ])
    Object.defineProperty(types, name, { get: () => runtime.types[key] });
  const data = {};
  for (const [name, key] of [
    ['environments', '环境类型'],
    ['materials', '材质'],
  ])
    Object.defineProperty(data, name, { get: () => runtime.data[key] });
  const effects = {
    getDamage: (selected) => (assertActor(selected), runtime.rules.combat.伤害玩家),
    getLog: (selected) => (assertActor(selected), runtime.rules.notifications.添加日志),
    getNotify: (selected) => (assertActor(selected), runtime.rules.notifications.显示通知),
    getRandom: (selected) => (assertActor(selected), runtime.state.game.prng),
    getPlaceItem: (selected) => (assertActor(selected), runtime.rules.placement.放置物品到单元格),
    getDestroyItem: (selected) => (assertActor(selected), runtime.rules.inventory.处理销毁物品),
    getBurnWoodenScrolls: (selected) => (assertActor(selected), runtime.rules.environment.处理燃烧木质卷轴),
    getRefreshEquipment: (selected) => (assertActor(selected), runtime.rules.equipment.更新装备显示),
    getProgressType: (selected) => (assertActor(selected), runtime.types.进度条元素),
    getApplySource: (selected, source) => {
      assertActor(selected);
      return (...args) => Reflect.apply(source.应用效果, source, [selected, ...args]);
    },
    getRemoveSource: (selected, source) => {
      assertActor(selected);
      return (...args) => Reflect.apply(source.移除效果, source, [selected, ...args]);
    },
    getRemoveStatus: (selected, status) => (assertActor(selected), status.移除状态),
    getTickStatus: (selected, status) => (assertActor(selected), status.更新状态),
    getReceiveStatus: (selected, entity) => (assertActor(selected), entity.获得效果),
    getEntityDamage: (selected, entity) => (assertActor(selected), entity.受伤),
    getItemName: (selected, item) => (assertActor(selected), item.获取名称),
    getUpdateCountdown: (selected, item) => (assertActor(selected), item.更新倒计时),
    getRefreshPet: (selected, pet) => (assertActor(selected), pet.更新宠物管理窗口),
    getUpdateProgress: (selected, progress) => (assertActor(selected), progress.更新),
    getDestroyProgress: (selected, progress) => (assertActor(selected), progress.销毁),
  };
  return {
    world,
    types,
    data,
    effects,
    actor,
    shouldTickEntity: (entity) => shouldTickWorldSurvivalSource(runtime, entity),
  };
}

function ownedPotionWorld(runtime) {
  const world = {};
  for (const [name, key] of [
    ['dungeon', '地牢'],
    ['monsters', '所有怪物'],
    ['monsterStatuses', '怪物状态表'],
  ]) {
    Object.defineProperty(world, name, {
      get: () => runtime.state.world[key],
      set: (value) => {
        runtime.state.world[key] = value;
      },
    });
  }
  return world;
}

function ownedPotionTypes(runtime) {
  const types = {};
  for (const [name, key] of [
    ['pet', '宠物'],
    ['monster', '怪物'],
    ['thief', '盗贼怪物'],
    ['coin', '金币'],
    ['corrosionMonster', '腐蚀怪物'],
  ])
    Object.defineProperty(types, name, { get: () => runtime.types[key] });
  return types;
}

function ownedPotionData(runtime) {
  const data = {};
  for (const [name, key] of [
    ['effectNames', '效果名称编号映射'],
    ['effectColors', '效果颜色编号映射'],
    ['monsterStates', '怪物状态'],
    ['materials', '材质'],
  ])
    Object.defineProperty(data, name, { get: () => runtime.data[key] });
  Object.defineProperties(data, {
    icons: { get: () => runtime.state.render.图标映射 },
    initialEnergy: { get: () => runtime.state.game.自定义全局设置.初始能量值 },
  });
  return data;
}

/**
 * The potion domain of one player: the world, types and data are shared, `effects` and `status`
 * are that player's own (application/world-actor-capabilities.js builds them for another
 * player's body, whose potions then act on that body).
 */
export function createActorPotionScope(runtime, actor, effects, status) {
  return {
    actor,
    ports: {
      world: ownedPotionWorld(runtime),
      types: ownedPotionTypes(runtime),
      data: ownedPotionData(runtime),
      effects,
      status,
    },
    getStatusType: () => createActorStatusType(actor, status),
    bindSource: (source) => source,
    owned: true,
  };
}

function createOwnedScope(runtime) {
  const actor = getLocalActor(runtime);
  const assertActor = (selected) => {
    if (selected !== actor) throw new TypeError('Potion operation requires this runtime local actor');
  };
  const effects = {
    getNotify: (selected) => (assertActor(selected), runtime.rules.notifications.显示通知),
    getLog: (selected) => (assertActor(selected), runtime.rules.notifications.添加日志),
    getDraw: (selected) => (assertActor(selected), runtime.rules.renderer.绘制),
    getRandom: (selected) => (assertActor(selected), runtime.state.game.prng),
    getDestroy: (selected) => (assertActor(selected), runtime.rules.inventory.处理销毁物品),
    getCollect: (selected) => (assertActor(selected), runtime.rules.inventory.尝试收集物品),
    getPlaceItem: (selected) => (assertActor(selected), runtime.rules.placement.放置物品到单元格),
    getPlaceMonster: (selected) => (assertActor(selected), runtime.rules.placement.放置怪物到单元格),
    getCellEffect: (selected) => (assertActor(selected), runtime.rules.effects.计划显示格子特效),
    getRefreshInventory: (selected) => (assertActor(selected), runtime.rules.inventory.更新背包显示),
    getRefreshEquipment: (selected) => (assertActor(selected), runtime.rules.equipment.更新装备显示),
    getEntityDamage: (selected, entity) => (assertActor(selected), entity.受伤),
    getRefreshPet: (selected, pet) => (assertActor(selected), pet.更新宠物管理窗口),
    getRestoreBackground: (selected, entity) => (assertActor(selected), entity.恢复背景类型),
    getItemName: (selected, item) => (assertActor(selected), item.获取名称),
  };
  return createActorPotionScope(runtime, actor, effects, createStatusPorts(runtime, actor, assertActor));
}

function getOwnedScope(runtime) {
  if (!explicitLocalScopes.has(runtime)) explicitLocalScopes.set(runtime, createOwnedScope(runtime));
  return explicitLocalScopes.get(runtime);
}

/** Local inventory ingress uses this complete actor-owned potion domain. */
export function getLocalPotionDomain(runtime) {
  const scope = getOwnedScope(runtime);
  return { actor: scope.actor, ports: scope.ports };
}

/** Resolve either a bound item domain or the runtime's local legacy fallback. */
export function resolvePotionContext(runtime, item, actor = null) {
  if (actor != null) {
    if (!isPlayerContext(actor)) throw new TypeError('Potion operation requires an explicit actor');
    const owner = getItemOwner(item);
    if (owner && owner !== actor) throw new TypeError('Potion operation belongs to another actor');
    if (owner) return resolvePotionScope(item, () => getOwnedScope(runtime));
    // Another player's body drinking an unbound potion uses that player's own potion domain.
    const other = potionScopeFor(runtime, actor);
    if (other) return other;
    assertLocalActor(runtime, actor);
    return getOwnedScope(runtime);
  }
  return resolvePotionScope(item, () => {
    if (!localScopes.has(runtime)) localScopes.set(runtime, createLocalScope(runtime));
    return localScopes.get(runtime);
  });
}
