import {
  collectPoisonLiquid,
  registerPoisonLiquid,
  removePoisonLiquid,
  updatePoisonLiquid,
} from '../features/world/poison-liquid.js';
import { getLocalActorScope } from './actor-directory.js';
import { assertRuleActor, isWorldActor, protectionFor, statusTypeFor } from './actor-rules.js';
import { isWorldEnvironmentTarget } from './world-environment-targets.js';
import { getWorldActorLog, getWorldActorNotification } from './world-actor-feedback.js';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  // The local player, or another player's body (application/world-actors.js).
  assertRuleActor(runtime, actor, 'Poison liquid player contact');
}

function createPorts(runtime) {
  const world = {};
  Object.defineProperties(world, {
    dungeon: { get: () => runtime.state.world.地牢 },
    timers: {
      get: () => runtime.state.world.所有计时器,
      set: (value) => {
        runtime.state.world.所有计时器 = value;
      },
    },
    gameState: { get: () => runtime.state.game.游戏状态 },
  });
  const ports = {
    world,
    data: {
      get itemCellType() {
        return runtime.data.单元格类型.物品;
      },
    },
    assertPlayer(actor) {
      assertLocalActor(runtime, actor);
    },
    getActors(actor) {
      assertLocalActor(runtime, actor);
      // A native contact is already bound to its actual entrant. Another retained body's old
      // coordinate must not steal the contact and trip the foreign-victim rejection below.
      if (isWorldActor(runtime, actor)) return isWorldEnvironmentTarget(runtime, actor) ? [actor] : [];
      if (runtime.players?.localIsObserver === true) return [];
      return getLocalActorScope(runtime).actors;
    },
    assertVictim(actor, victim) {
      assertLocalActor(runtime, actor);
      if (victim !== actor) throw new TypeError('Poison liquid cannot affect a foreign actor');
    },
    getProtection(actor) {
      assertLocalActor(runtime, actor);
      return protectionFor(runtime, actor);
    },
    getStatusEffectType(actor) {
      assertLocalActor(runtime, actor);
      return statusTypeFor(runtime, actor);
    },
    getPoisonColor(actor, item) {
      assertLocalActor(runtime, actor);
      return runtime.data.效果颜色编号映射[item.颜色索引] || '#008000';
    },
    notify(actor, ...args) {
      assertLocalActor(runtime, actor);
      const notify = isWorldActor(runtime, actor)
        ? getWorldActorNotification(runtime, actor)
        : runtime.rules.notifications.显示通知;
      return notify.call(void 0, ...args);
    },
    logFor(actor, ...args) {
      assertLocalActor(runtime, actor);
      const log = isWorldActor(runtime, actor)
        ? getWorldActorLog(runtime, actor)
        : runtime.rules.notifications.添加日志;
      return log.call(void 0, ...args);
    },
    render() {
      return runtime.rules.renderer.绘制.call(void 0);
    },
    remove(item) {
      return removePoisonLiquid(item, ports);
    },
  };
  return ports;
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function registerPoisonLiquidForRuntime(runtime, item, configuration) {
  return registerPoisonLiquid(item, configuration, getPorts(runtime));
}

export function collectPoisonLiquidForRuntime(runtime, entrant, actor, item) {
  if (entrant === '玩家') assertLocalActor(runtime, actor);
  return collectPoisonLiquid(actor, entrant, item, getPorts(runtime));
}

export function updatePoisonLiquidForRuntime(runtime, item) {
  return updatePoisonLiquid(item, getPorts(runtime));
}

export function removePoisonLiquidForRuntime(runtime, item) {
  return removePoisonLiquid(item, getPorts(runtime));
}

export function getPoisonLiquidColorForRuntime(runtime, item) {
  return runtime.data.效果颜色编号映射[item.颜色索引] || '#008000';
}

export function getPoisonLiquidColorTableForRuntime(runtime) {
  return runtime.data.效果颜色编号映射;
}
