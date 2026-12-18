import { updateItemCountdownForActor } from './item-lifecycle.js';
import { runActorInventoryOperation } from './player-items.js';
import { equipPlayerItem, unequipPlayerItem } from '../features/inventory/equipment-state.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import {
  collectFireItem,
  collectTorch,
  dropTorch,
  equipTorch,
  extinguishFireItem,
  extinguishTorch,
  fireItemColor,
  initializeFireItem,
  unequipTorch,
  updateFireItem,
  updateTorch,
  useTorch,
} from '../features/items/fire-lifecycle.js';
import { getLocalActor } from './actor-directory.js';
import { assertRuleActor, itemDomainsFor, messageFor, statusTypeFor } from './actor-rules.js';
import { getWorldActorProjectileContext } from './world-actor-projectiles.js';
import { igniteSmokeNetworkForProjectile } from './smoke-ignition.js';
import { getLocalStatusEffectPorts } from './player-status-effect.js';
import { resolveWorldExplorationContext } from './world-actor-exploration-lifetime.js';
import { discardTorchWorldEffect, discardAbsentTorchWorldEffect } from './world-actor-fire-effects.js';
import { withLocalIlluminationInvalidation } from './lighting.js';

const worldPortsByRuntime = new WeakMap();
const actorCapabilitiesByRuntime = new WeakMap();
const projectileWorldPorts = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (!actor) throw new TypeError('Fire lifecycle operation requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Fire lifecycle operation requires this runtime local actor');
}

function createWorldPorts(runtime) {
  const world = {};
  for (const [name, key] of [
    ['dungeon', '地牢'],
    ['weather', '当前天气效果'],
    ['gameState', '游戏状态'],
  ]) {
    const domain = name === 'gameState' ? 'game' : 'world';
    Object.defineProperty(world, name, { get: () => runtime.state[domain][key] });
  }
  Object.defineProperty(world, 'timers', {
    get: () => runtime.state.world.所有计时器,
    set: (value) => {
      runtime.state.world.所有计时器 = value;
    },
  });
  world.getRandom = () => runtime.state.game.prng.call(void 0);
  world.createFireItem = (configuration) => {
    const Fire = runtime.types.火焰物品;
    return new Fire(configuration);
  };
  world.placeItem = (item, x, y) =>
    Reflect.apply(runtime.rules.placement.放置物品到单元格, void 0, [item, x, y]);
  world.igniteSmokeNetwork = (smoke) =>
    Reflect.apply(runtime.rules.environment.引燃烟雾网络, void 0, [smoke]);
  world.addLog = (...args) => Reflect.apply(runtime.rules.notifications.添加日志, void 0, args);
  world.draw = () => Reflect.apply(runtime.rules.renderer.绘制, void 0, []);

  const environment = {};
  for (const [name, key] of [
    ['water', '水'],
    ['bloodWater', '血水'],
    ['grass', '草地'],
  ]) {
    Object.defineProperty(environment, name, { get: () => runtime.data.环境类型[key] });
  }

  const types = {};
  for (const [name, key] of [
    ['fireItem', '火焰物品'],
    ['bomb', '炸弹'],
    ['woodenFence', '木栅栏'],
    ['smoke', '烟雾'],
    ['smokeBomb', '烟雾弹'],
    ['shrub', '灌木丛'],
  ]) {
    Object.defineProperty(types, name, { get: () => runtime.types[key] });
  }

  return {
    world,
    environment,
    types,
    data: {
      get itemCellType() {
        return runtime.data.单元格类型.物品;
      },
      get effectColors() {
        return runtime.data.效果颜色编号映射;
      },
    },
    platform: {
      setTimeout: (callback, delay) => runtime.platform.setTimeout.call(void 0, callback, delay),
    },
  };
}

function createActorCapabilities(runtime) {
  return {
    // Contact (fire, torch pickup) is the stepping player's: the local player or another body.
    assertActor: (actor) => assertRuleActor(runtime, actor, 'Fire item contact'),
    equipment: {
      getActive(actor) {
        assertLocalActor(runtime, actor);
        return getActiveEquipment(actor);
      },
      getEquip(actor, item) {
        assertLocalActor(runtime, actor);
        return item.装备;
      },
      equip(actor, item) {
        assertLocalActor(runtime, actor);
        return equipPlayerItem(actor, item);
      },
      unequip(actor, item) {
        assertLocalActor(runtime, actor);
        return unequipPlayerItem(actor, item);
      },
      refresh(actor) {
        assertLocalActor(runtime, actor);
        return Reflect.apply(runtime.rules.equipment.更新装备显示, void 0, []);
      },
    },
    inventory: {
      has(actor, id) {
        assertLocalActor(runtime, actor);
        return actor.inventory.has(id);
      },
      destroy(actor, id, direct) {
        assertLocalActor(runtime, actor);
        return runActorInventoryOperation(runtime, actor, 'destroyItem', id, direct);
      },
      refresh(actor) {
        assertLocalActor(runtime, actor);
        return Reflect.apply(runtime.rules.inventory.更新背包显示, void 0, []);
      },
      thawPotions(actor) {
        assertLocalActor(runtime, actor);
        return Reflect.apply(runtime.rules.weather.解冻药水, void 0, [actor]);
      },
    },
    itemLifecycle: {
      updateCountdown(actor, item) {
        assertLocalActor(runtime, actor);
        return updateItemCountdownForActor(runtime, actor, item);
      },
    },
    notify(actor, ...args) {
      assertLocalActor(runtime, actor);
      return Reflect.apply(runtime.rules.notifications.显示通知, void 0, args);
    },
    addLog(actor, ...args) {
      assertRuleActor(runtime, actor, 'Fire item contact');
      return Reflect.apply(messageFor(runtime, actor, runtime.rules.notifications.添加日志), void 0, args);
    },
    applyBurningEffect(actor, item) {
      assertRuleActor(runtime, actor, 'Fire item contact');
      const StatusEffect = statusTypeFor(runtime, actor);
      const color = Reflect.apply(item.获取火焰颜色, item, []);
      const icon = runtime.state.render.图标映射.火焰;
      const duration = item.自定义数据.get('火焰持续');
      const strength = item.自定义数据.get('火焰强度');
      return new StatusEffect('火焰', color, icon, duration, null, null, null, strength);
    },
  };
}

function getWorldPorts(runtime) {
  if (!worldPortsByRuntime.has(runtime)) worldPortsByRuntime.set(runtime, createWorldPorts(runtime));
  return worldPortsByRuntime.get(runtime);
}

export function getFireLifecycleWorldPorts(runtime) {
  return getWorldPorts(runtime);
}

function torchContext(runtime, item, actor) {
  return (
    resolveWorldExplorationContext(runtime, item, actor) ?? {
      actor,
      ports: getLocalActorPorts(runtime, actor),
    }
  );
}

function getFireWorldPorts(runtime, item) {
  const projectile = getWorldActorProjectileContext(runtime, item);
  if (!projectile) return getWorldPorts(runtime);
  if (!projectileWorldPorts.has(projectile)) {
    const base = getWorldPorts(runtime);
    const world = Object.create(base.world);
    Object.defineProperties(world, {
      dungeon: { get: () => (projectile.check(), projectile.dungeon) },
      timers: {
        get: () => (projectile.check(), runtime.state.world.所有计时器),
        set: (value) => {
          projectile.check();
          runtime.state.world.所有计时器 = value;
        },
      },
    });
    world.createFireItem = (configuration) => projectile.createFire(configuration);
    world.placeItem = (source, x, y) => {
      projectile.check();
      try {
        const placed = base.world.placeItem(source, x, y);
        if (!placed) discardTorchWorldEffect(projectile, source);
        return placed;
      } catch (error) {
        discardTorchWorldEffect(projectile, source);
        throw error;
      }
    };
    world.igniteSmokeNetwork = (smoke) => igniteSmokeNetworkForProjectile(runtime, smoke, projectile);
    world.triggerBomb = (bomb) => {
      if (!bomb.能否拾起) projectile.bind(bomb);
      return bomb.触发爆炸();
    };
    world.addLog = () => {};
    projectileWorldPorts.set(projectile, { ...base, world });
  }
  return projectileWorldPorts.get(projectile);
}

function getActorCapabilities(runtime) {
  if (!actorCapabilitiesByRuntime.has(runtime))
    actorCapabilitiesByRuntime.set(runtime, createActorCapabilities(runtime));
  return actorCapabilitiesByRuntime.get(runtime);
}

function getLocalActorPorts(runtime, actor) {
  assertLocalActor(runtime, actor);
  return { ...getWorldPorts(runtime), actor: getActorCapabilities(runtime) };
}

/** Contact by whoever stepped in; equipment and inventory operations stay local-only. */
function getContactPorts(runtime, actor) {
  assertRuleActor(runtime, actor, 'Fire item contact');
  return { ...getWorldPorts(runtime), actor: getActorCapabilities(runtime) };
}

export function initializeFireItemForRuntime(runtime, item, configuration) {
  return withLocalIlluminationInvalidation(runtime, () =>
    initializeFireItem(item, configuration, getWorldPorts(runtime)),
  );
}

export function updateFireItemForRuntime(runtime, item) {
  const projectile = getWorldActorProjectileContext(runtime, item);
  if (projectile && !projectile.active(item)) return;
  try {
    return withLocalIlluminationInvalidation(runtime, () =>
      updateFireItem(item, getFireWorldPorts(runtime, item)),
    );
  } finally {
    if (projectile) discardAbsentTorchWorldEffect(projectile, item);
  }
}

export function extinguishFireItemForRuntime(runtime, item) {
  const projectile = getWorldActorProjectileContext(runtime, item);
  if (projectile && !projectile.active(item)) return;
  try {
    return withLocalIlluminationInvalidation(runtime, () =>
      extinguishFireItem(item, getFireWorldPorts(runtime, item)),
    );
  } finally {
    if (projectile) discardAbsentTorchWorldEffect(projectile, item);
  }
}

export function collectFireItemForRuntime(runtime, item, enterer, actor) {
  const projectile = getWorldActorProjectileContext(runtime, item);
  if (projectile && !projectile.active(item)) return false;
  if (projectile && enterer === '玩家') {
    const base = getContactPorts(runtime, actor);
    const status = itemDomainsFor(runtime, actor)?.weapon.status ?? getLocalStatusEffectPorts(runtime);
    return collectFireItem(enterer, item, actor, {
      ...getFireWorldPorts(runtime, item),
      actor: {
        ...base.actor,
        applyBurningEffect(selected, fire) {
          assertRuleActor(runtime, selected, 'Projectile fire contact');
          const Status = projectile.createStatusType(selected, status);
          return new Status(
            '火焰',
            fire.获取火焰颜色(),
            runtime.state.render.图标映射.火焰,
            fire.自定义数据.get('火焰持续'),
            null,
            null,
            selected,
            fire.自定义数据.get('火焰强度'),
          );
        },
      },
    });
  }
  if (enterer !== '玩家') return collectFireItem(enterer, item, actor, getWorldPorts(runtime));
  return collectFireItem(enterer, item, actor, getContactPorts(runtime, actor));
}

export function getFireItemColorForRuntime(runtime, item) {
  return fireItemColor(item, getWorldPorts(runtime));
}

export function equipTorchForRuntime(runtime, item, actor) {
  const context = torchContext(runtime, item, actor);
  return withLocalIlluminationInvalidation(runtime, () => equipTorch(context.actor, item, context.ports));
}

export function unequipTorchForRuntime(runtime, item, actor) {
  const context = torchContext(runtime, item, actor);
  return withLocalIlluminationInvalidation(runtime, () => unequipTorch(context.actor, item, context.ports));
}

export function useTorchForRuntime(runtime, item, actor) {
  const context = torchContext(runtime, item, actor);
  return withLocalIlluminationInvalidation(runtime, () => useTorch(context.actor, item, context.ports));
}

export function updateTorchForRuntime(runtime, item, actor) {
  const context = torchContext(runtime, item, actor);
  return withLocalIlluminationInvalidation(runtime, () => updateTorch(context.actor, item, context.ports));
}

export function extinguishTorchForRuntime(runtime, item, actor) {
  const context = torchContext(runtime, item, actor);
  return withLocalIlluminationInvalidation(runtime, () =>
    extinguishTorch(context.actor, item, context.ports),
  );
}

export function dropTorchForRuntime(runtime, item, x, y, actor) {
  const context = torchContext(runtime, item, actor);
  return withLocalIlluminationInvalidation(runtime, () =>
    dropTorch(context.actor, item, x, y, context.ports),
  );
}

export function collectTorchForRuntime(runtime, item, enterer, actor) {
  if (enterer !== '玩家') return collectTorch(enterer, item, actor, getWorldPorts(runtime));
  const context = resolveWorldExplorationContext(runtime, item, actor);
  return withLocalIlluminationInvalidation(runtime, () =>
    context
      ? collectTorch(enterer, item, context.actor, context.ports)
      : collectTorch(enterer, item, actor, getContactPorts(runtime, actor)),
  );
}
