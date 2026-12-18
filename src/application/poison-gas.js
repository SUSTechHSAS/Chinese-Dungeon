import { collectPoisonGas, removePoisonGas, updatePoisonGas } from '../features/world/poison-gas.js';
import { getLocalActor } from './actor-directory.js';
import { assertRuleActor, protectionFor, statusTypeFor } from './actor-rules.js';
import { isWorldEnvironmentTarget, worldEnvironmentContactActors } from './world-environment-targets.js';
import { withConsumableWorldEffect } from './world-actor-consumable-effects.js';
import { isWorldWeaponTarget } from './world-actor-targeting.js';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  // The local player, or another player's body (application/world-actors.js).
  assertRuleActor(runtime, actor, 'Poison gas player contact');
}

function createPorts(runtime) {
  const localActor = getLocalActor(runtime);
  const world = {};
  Object.defineProperties(world, {
    dungeon: { get: () => runtime.state.world.地牢 },
    timers: {
      get: () => runtime.state.world.所有计时器,
      set: (value) => {
        runtime.state.world.所有计时器 = value;
      },
    },
  });

  const ports = {
    world,
    data: {
      get itemCellType() {
        return runtime.data.单元格类型.物品;
      },
    },
    types: {
      get monster() {
        return runtime.types.怪物;
      },
      get ghostMonster() {
        return runtime.types.幽灵怪物;
      },
      get statusEffect() {
        return runtime.types.状态效果;
      },
    },
    notifications: {
      addLog(...args) {
        return runtime.rules.notifications.添加日志.call(void 0, ...args);
      },
    },
    assertPlayer(actor) {
      assertLocalActor(runtime, actor);
    },
    getActors(actor) {
      assertLocalActor(runtime, actor);
      return worldEnvironmentContactActors(runtime, actor);
    },
    assertVictim(actor, victim) {
      assertLocalActor(runtime, actor);
      if (victim !== actor) throw new TypeError('Poison gas cannot affect a foreign actor');
    },
    getProtection(actor) {
      assertLocalActor(runtime, actor);
      return protectionFor(runtime, actor);
    },
    getPlayerStatusEffect(actor) {
      assertLocalActor(runtime, actor);
      return statusTypeFor(runtime, actor);
    },
    getPoisonColor(actor) {
      assertLocalActor(runtime, actor);
      return runtime.data.效果颜色编号映射[runtime.data.效果名称编号映射.中毒];
    },
    getGasColor(item) {
      return runtime.data.效果颜色编号映射[item.颜色索引] || '#008000';
    },
    remove(item) {
      return removePoisonGas(item, ports);
    },
    render() {
      return runtime.rules.renderer.绘制.call(void 0);
    },
    localActor,
  };
  return ports;
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function collectPoisonGasForRuntime(runtime, entrant, actor, item) {
  return withConsumableWorldEffect(runtime, item, (context) => {
    if (entrant === '玩家') {
      assertLocalActor(runtime, actor);
      if (!isWorldEnvironmentTarget(runtime, actor)) return false;
    }
    const ports = getPorts(runtime);
    if (!context) return collectPoisonGas(entrant, actor, item, ports);
    if (entrant === '玩家') return false; // Native player-source clouds are friendly to players.
    if (
      !isWorldWeaponTarget(runtime, entrant) ||
      entrant.x !== item.x ||
      entrant.y !== item.y ||
      context.dungeon[item.y]?.[item.x]?.关联怪物 !== entrant
    )
      return false;
    const types = Object.create(ports.types);
    Object.defineProperty(types, 'statusEffect', { value: context.createStatusType() });
    return collectPoisonGas(entrant, actor, item, {
      ...ports,
      types,
      notifications: {
        addLog(message, level) {
          context.check();
          if (context.actor === getLocalActor(runtime)) return ports.notifications.addLog(message, level);
          return runtime.events?.emit?.('actor:log', { id: context.actor.id, message, level });
        },
      },
    });
  });
}

export function updatePoisonGasForRuntime(runtime, item) {
  return withConsumableWorldEffect(runtime, item, () => updatePoisonGas(item, getPorts(runtime)));
}

export function removePoisonGasForRuntime(runtime, item) {
  return withConsumableWorldEffect(runtime, item, () => removePoisonGas(item, getPorts(runtime)));
}

export function getPoisonGasColorForRuntime(runtime, item) {
  return getPorts(runtime).getGasColor(item);
}

export function getPoisonGasColorTableForRuntime(runtime) {
  return runtime.data.效果颜色编号映射;
}
