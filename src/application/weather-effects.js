import {
  isNearFireSource,
  processColdWeatherEffect,
  processWeatherEffects,
  thawPotions,
} from '../features/weather/effects.js';
import { getLocalActor } from './actor-directory.js';
import { hasOtherPlayers, statusTypeFor } from './actor-rules.js';
import { worldEnvironmentTargets } from './world-environment-targets.js';
import { getWorldActorLog } from './world-actor-feedback.js';

const localPorts = new WeakMap();

function getPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const world = {};
    Object.defineProperties(world, {
      currentWeather: { get: () => runtime.state.world.当前天气效果 },
      dungeon: { get: () => runtime.state.world.地牢 },
      dungeonSize: { get: () => runtime.state.world.地牢大小 },
      monsterStatuses: { get: () => runtime.state.world.怪物状态表 },
    });
    localPorts.set(runtime, {
      world,
      get localIsObserver() {
        return runtime.players?.localIsObserver === true;
      },
      types: {
        getTorch: () => runtime.types.火把,
        getFireItem: () => runtime.types.火焰物品,
        getPotion: () => runtime.types.药水类,
        getStatusEffect: () => runtime.types.状态效果,
      },
      game: {
        getRandom: () => runtime.state.game.prng,
      },
      view: {
        get iceMonsterIcon() {
          return runtime.state.render.图标映射.冰冻怪物;
        },
      },
      notifications: {
        getAddLog: () => runtime.rules.notifications.添加日志,
      },
      inventory: {
        getUpdateDisplay: () => runtime.rules.inventory.更新背包显示,
      },
      weather: {
        getThunderstorm: () => runtime.rules.weather.处理雷暴效果,
        getWind: () => runtime.rules.weather.处理大风效果,
        getCold: () => runtime.rules.weather.处理严寒效果,
        getThawPotions: () => runtime.rules.weather.解冻药水,
        getIsNearFire: () => runtime.rules.weather.是否靠近火源,
      },
      otherPlayers: () => {
        if (!hasOtherPlayers(runtime)) return [];
        const local = getLocalActor(runtime);
        return worldEnvironmentTargets(runtime).filter((body) => body !== local);
      },
      forPlayer: (other) => otherPlayerPorts(runtime, other),
    });
  }
  return localPorts.get(runtime);
}

const otherPorts = new WeakMap();

/**
 * Weather ports for another player's body: the cold freezes that player and the potions in their
 * backpack, fire nearby thaws them. The original log goes privately to that body, never to
 * the local observer's log or backpack panel.
 */
function otherPlayerPorts(runtime, other) {
  if (!otherPorts.has(other)) {
    const shared = getPorts(runtime);
    const noop = () => undefined;
    const ports = {
      ...shared,
      types: { ...shared.types, getStatusEffect: () => statusTypeFor(runtime, other) },
      notifications: { getAddLog: () => getWorldActorLog(runtime, other) },
      inventory: { getUpdateDisplay: () => noop },
      weather: {
        ...shared.weather,
        getThawPotions: () => () => thawPotions(other, ports),
        getIsNearFire: () => (x, y) => isNearFireSource(other, x, y, shared),
      },
    };
    otherPorts.set(other, ports);
  }
  return otherPorts.get(other);
}

function resolveLocalActor(runtime, actor) {
  const localActor = getLocalActor(runtime);
  if (actor === undefined) return localActor;
  if (actor !== localActor) throw new TypeError('Weather effects only support the current local actor');
  return actor;
}

export function processLocalWeatherEffects(runtime, actor) {
  return processWeatherEffects(resolveLocalActor(runtime, actor), getPorts(runtime));
}

export function isNearLocalFireSource(runtime, targetX, targetY, actor) {
  return isNearFireSource(resolveLocalActor(runtime, actor), targetX, targetY, getPorts(runtime));
}

export function thawLocalPotions(runtime, actor) {
  return thawPotions(resolveLocalActor(runtime, actor), getPorts(runtime));
}

export function processLocalColdWeatherEffect(runtime, actor) {
  return processColdWeatherEffect(resolveLocalActor(runtime, actor), getPorts(runtime));
}
