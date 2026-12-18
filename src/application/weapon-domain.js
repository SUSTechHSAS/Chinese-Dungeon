import { getLocalStatusEffectPorts } from './player-status-effect.js';
import { createWeaponPorts } from '../features/combat/weapon-domain.js';
import { collectActorInventoryItem } from './player-items.js';
import { spendEnergy } from '../features/player/actor-resources.js';
import { getItemOwner, resolveItemDomain } from '../features/items/ownership.js';
import { createItemWorkflowScope } from '../features/items/workflow-scope.js';
import { getMagnetBackpackButton, getMagnetEffectsContainer } from '../ui/items/magnet-collection-visual.js';
import { getLocalActor } from './actor-directory.js';
import { itemDomainsFor } from './actor-rules.js';
import { getSkeletonMinion } from './world-actor-minions.js';
import { getWorldTrackingWind } from './world-actor-tracking-wind.js';

const localDomains = new WeakMap();
const builtinMethods = new WeakMap();

function withManagedMonsterRelocation(runtime, ports) {
  ports.relocateMonster = (target, x, y, check) => {
    const record = getSkeletonMinion(runtime, target) ?? getWorldTrackingWind(runtime, target);
    return record ? record.relocate(x, y, check) : undefined;
  };
  return ports;
}

function methodsFor(runtime) {
  if (!builtinMethods.has(runtime)) builtinMethods.set(runtime, new WeakMap());
  return builtinMethods.get(runtime);
}

/** Only exact methods installed by this runtime can continue an existing weapon execution. */
export function registerWeaponMethods(runtime, Type, implementations) {
  const methods = methodsFor(runtime);
  for (const [name, implementation] of Object.entries(implementations)) {
    const method = Object.getOwnPropertyDescriptor(Type.prototype, name)?.value;
    if (typeof method !== 'function' || typeof implementation !== 'function')
      throw new TypeError('Invalid scoped weapon method: ' + name);
    methods.set(method, implementation);
  }
}

/** Method metadata is explicit; no execution scope is lent to unknown or cross-runtime overrides. */
export function withWeaponMethodDispatch(scope, runtime) {
  const methods = methodsFor(runtime);
  return Object.freeze({ ...scope, getBuiltinWeaponMethod: (selected) => methods.get(selected) });
}

function weaponDomainParts(runtime, actor) {
  const world = {};
  for (const [name, key] of [
    ['dungeon', '地牢'],
    ['size', '地牢大小'],
    ['weather', '当前天气效果'],
    ['monsterStatuses', '怪物状态表'],
    ['timers', '所有计时器'],
    ['monsters', '所有怪物'],
  ]) {
    Object.defineProperty(world, name, { get: () => runtime.state.world[key] });
  }
  const data = {};
  for (const [name, key] of [
    ['buffTypes', '融合Buff类型'],
    ['materials', '材质'],
    ['effectColors', '效果颜色编号映射'],
    ['effectNames', '效果名称编号映射'],
    ['cellTypes', '单元格类型'],
    ['monsterStates', '怪物状态'],
    ['environments', '环境类型'],
  ])
    Object.defineProperty(data, name, { get: () => runtime.data[key] });
  const effects = {
    getRandom: () => runtime.state.game.prng,
    getLog: () => runtime.rules.notifications.添加日志,
    getNotify: () => runtime.rules.notifications.显示通知,
    getInitialEnergy: () => runtime.state.game.自定义全局设置.初始能量值,
    getShowHUD: () => runtime.rules.input.触发HUD显示,
    getDestroyItem: () => runtime.rules.inventory.处理销毁物品,
    getRefreshInventory: () => runtime.rules.inventory.更新背包显示,
    getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
    getCellEffect: () => runtime.rules.effects.计划显示格子特效,
    getSetTimeout: () => runtime.platform.setTimeout,
    getCloneItem: () => runtime.rules.cloning.克隆物品,
    getSpendEnergy: (selectedActor) => (amount) =>
      spendEnergy(selectedActor, amount, false, {
        getInfiniteEnergy: () => runtime.state.editor?.调试无限能量,
        getInitialEnergy: () => runtime.state.game.自定义全局设置.初始能量值,
        getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
        getNotify: () => runtime.rules.notifications.显示通知,
      }),
    getInventory: (selectedActor) => selectedActor.inventory,
    getInventoryCapacity: (selectedActor) => selectedActor.inventoryCapacity,
    getCollectItem: (selectedActor) => (item, direct) =>
      collectActorInventoryItem(runtime, selectedActor, item, direct),
    getDocument: () => runtime.platform.document,
    getCanvas: () => runtime.view.canvas,
    getEffectsContainer: () => getMagnetEffectsContainer(runtime.platform.document),
    getBackpackButton: () => () => getMagnetBackpackButton(runtime.platform.document),
    getIconHTML: () => runtime.rules.icons.getIconHTML,
    getCreateItemAnimation: () => runtime.rules.effects.创建并播放物品移动动画,
    getCellSize: () => runtime.state.game.单元格大小,
    getCameraX: () => runtime.state.render.当前相机X,
    getCameraY: () => runtime.state.render.当前相机Y,
    getOptionalGlobal: (_selectedActor, name) => runtime.platform.optionalGlobal(name),
    getBaseItemName: () => runtime.types.物品.prototype.获取名称,
    getWeaponName: (selectedActor, item) => {
      if (selectedActor !== actor)
        throw new TypeError('Weapon name adapter requires this runtime local actor');
      return Reflect.apply(item.获取名称, item, []);
    },
    getTargetDamage: (_actor, target) => target.受伤,
    getKnockbackMethod: (_actor, target, name) => target[name],
    getStatusType: () => runtime.types.状态效果,
    getGridPath: () => runtime.rules.pathfinding.广度优先搜索路径,
    getLineOfSight: () => runtime.rules.pathfinding.检查视线,
    getArchmageType: () => runtime.types.大魔法师,
    getEffectIcon: (_actor, name) => runtime.state.render.图标映射[name],
    getCanStep: () => runtime.rules.movement.检查移动可行性,
    getStraightPath: () => runtime.rules.pathfinding.获取直线路径,
    getQuickLine: () => runtime.rules.pathfinding.快速直线检查,
    getPositionAvailable: () => runtime.rules.placement.位置是否可用,
    getEntityType: (_actor, name) => runtime.types[name],
    getEntityMethod: (_actor, entity, name) => entity[name],
    getDraw: () => runtime.rules.renderer.绘制,
    getPlaceItem: () => runtime.rules.placement.放置物品到单元格,
    getIgniteSmoke: () => runtime.rules.environment.引燃烟雾网络,
    getWorldTimersWriter: () => {
      const owner = runtime.state.world;
      return (value) => {
        'use strict';
        owner.所有计时器 = value;
      };
    },
  };
  return { world, data, effects };
}

/** Live local capabilities, shared by legacy weapons and explicitly admitted local inventory roots.
 * Target overrides and UI still belong to this runtime; this is not a remote-actor adapter.
 */
export function getLocalWeaponDomain(runtime) {
  if (!localDomains.has(runtime)) {
    const actor = getLocalActor(runtime);
    const { world, data, effects } = weaponDomainParts(runtime, actor);
    localDomains.set(runtime, {
      actor,
      ports: withManagedMonsterRelocation(
        runtime,
        createWeaponPorts(actor, world, data, effects, getLocalStatusEffectPorts(runtime), {
          legacyLocalStats: true,
        }),
      ),
    });
  }
  return localDomains.get(runtime);
}

/**
 * The weapon ports of another player's body (application/world-actor-capabilities.js): the same
 * world rules, with `overrides` for what is that player's own. Stats are read from that player's
 * attributes, not through the local entity getters.
 */
export function createActorWeaponPorts(runtime, actor, overrides, status) {
  const { world, data, effects } = weaponDomainParts(runtime, actor);
  return withManagedMonsterRelocation(
    runtime,
    createWeaponPorts(actor, world, data, { ...effects, ...overrides }, status),
  );
}

/** Local calls keep their legacy ports; an admitted world actor uses the item's own binding. */
export function resolveWeaponContext(item, runtime) {
  const actor = getLocalActor(runtime);
  const owner = getItemOwner(item);
  if (owner && owner !== actor) {
    // Another player's own weapon runs with that player's domain (application/world-actors.js).
    if (itemDomainsFor(runtime, owner)?.weapon) return resolveItemDomain(item, 'weapon');
    throw new TypeError('Weapon belongs to another actor or is not the current runtime local actor');
  }
  return getLocalWeaponDomain(runtime);
}

/** One execution lifetime, captured before default-user getters or other effectful arguments. */
export function resolveWeaponScope(item, runtime, requiredPorts = []) {
  const owner = getItemOwner(item);
  const context = resolveWeaponContext(item, runtime);
  const scope = createItemWorkflowScope(item, context, owner, {
    ownershipError: 'Weapon belongs to another actor or changed execution context',
  });
  if (owner) {
    for (const name of requiredPorts) {
      const capability = context.ports[name];
      scope.check();
      if (typeof capability !== 'function') throw new TypeError('Missing owned weapon capability: ' + name);
    }
  }
  scope.check();
  return withWeaponMethodDispatch(scope, runtime);
}
