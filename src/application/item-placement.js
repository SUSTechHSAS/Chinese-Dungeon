import { isPositionAvailable, placeItemInCell, placeItemInRoom } from '../features/world/item-placement.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActorPresent, isWorldActorPetPresent } from './world-actor-presence.js';
import { ActorDirectory } from '../core/player-directory.js';

const portsByRuntime = new WeakMap();

function liveSelectors(runtime, entries) {
  const selectors = {};
  for (const [name, select] of Object.entries(entries)) {
    Object.defineProperty(selectors, name, { enumerable: true, get: () => select(runtime) });
  }
  return selectors;
}

function createPorts(runtime) {
  return {
    legacyReceiver: runtime.compat?.thisValue?.(undefined) ?? runtime.platform?.window,
    isPhysicalActor: (actor) =>
      !(runtime.players?.localIsObserver === true && runtime.players.local === actor) &&
      isWorldActorPresent(runtime, actor),
    isPhysicalPet: (pet, actor) =>
      !(runtime.players instanceof ActorDirectory) || isWorldActorPetPresent(runtime, actor, pet),
    world: liveSelectors(runtime, {
      dungeonSize: (current) => current.state.world.地牢大小,
      dungeon: (current) => current.state.world.地牢,
      timers: (current) => current.state.world.所有计时器,
      portals: (current) => current.state.world.所有传送门,
    }),
    cellTypes: liveSelectors(runtime, {
      room: (current) => current.data.单元格类型.房间,
      corridor: (current) => current.data.单元格类型.走廊,
      door: (current) => current.data.单元格类型.门,
    }),
    environmentTypes: liveSelectors(runtime, {
      lava: (current) => current.data.环境类型.岩浆,
      water: (current) => current.data.环境类型.水,
    }),
    materials: liveSelectors(runtime, {
      iron: (current) => current.data.材质.铁质,
    }),
    types: liveSelectors(runtime, {
      rangedPlant: (current) => current.types.远射植物,
      guardPlant: (current) => current.types.护卫植物,
      monsterSpawner: (current) => current.types.刷怪笼,
      switchPulser: (current) => current.types.开关脉冲器,
      sensor: (current) => current.types.侦测器,
      generator: (current) => current.types.发生器,
      immersivePortal: (current) => current.types.沉浸式传送门,
    }),
    rules: {
      getPositionAvailable: () => runtime.rules.placement.位置是否可用,
    },
    presentation: {
      getDraw: () => runtime.rules.renderer.绘制,
    },
    effects: {
      getScheduleGridEffects: () => runtime.rules.effects.计划显示格子特效,
    },
    notifications: {
      getAddLog: () => runtime.rules.notifications.添加日志,
    },
    random() {
      return Reflect.apply(runtime.state.game.prng, this.legacyReceiver, []);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function getItemPlacementPorts(runtime) {
  return getPorts(runtime);
}

export function isPositionAvailableWithActor(runtime, actor, x, y, considerPlayer, ignoreMonsters) {
  if (actor !== getLocalActor(runtime)) {
    throw new TypeError('Item placement admission requires this runtime local actor');
  }
  if (runtime.players instanceof ActorDirectory) {
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) return false;
    const bodiesBlock = considerPlayer === undefined || Boolean(considerPlayer);
    for (const body of runtime.players.list()) {
      if (body === actor || !isWorldActorPresent(runtime, body)) continue;
      if (bodiesBlock && body.position.x === x && body.position.y === y) return false;
      if (
        body.activePets.some(
          (pet) => isWorldActorPetPresent(runtime, body, pet) && pet.x === x && pet.y === y,
        )
      )
        return false;
    }
  }
  return isPositionAvailable(actor, getPorts(runtime), x, y, considerPlayer, ignoreMonsters);
}

export function isPositionAvailableWithRuntime(runtime, x, y, considerPlayer, ignoreMonsters) {
  return isPositionAvailableWithActor(runtime, getLocalActor(runtime), x, y, considerPlayer, ignoreMonsters);
}

export function placeItemInRoomWithRuntime(
  runtime,
  item,
  room,
  placedType = runtime.data.单元格类型.物品,
  disableGlow,
  showEffect,
  ignoreMonsters,
) {
  if (runtime.players?.localIsObserver && runtime.types.隐形虫洞陷阱 && item instanceof runtime.types.隐形虫洞陷阱)
    return false;
  return placeItemInRoom(getPorts(runtime), item, room, placedType, disableGlow, showEffect, ignoreMonsters);
}

export function placeItemInCellWithRuntime(
  runtime,
  item,
  x,
  y,
  placedType = runtime.data.单元格类型.物品,
  disableGlow,
  ignoreMonsters,
) {
  if (runtime.players?.localIsObserver && runtime.types.隐形虫洞陷阱 && item instanceof runtime.types.隐形虫洞陷阱)
    return false;
  return placeItemInCell(getPorts(runtime), item, x, y, placedType, disableGlow, ignoreMonsters);
}
