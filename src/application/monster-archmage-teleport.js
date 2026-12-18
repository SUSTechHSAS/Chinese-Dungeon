import { createRuntimeDateNowReader } from './runtime-clock.js';
import { getLocalActor } from './actor-directory.js';
import { getMonsterVisitedRooms } from './monster-exploration.js';

const localPorts = new WeakMap();

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Archmage teleport requires this runtime local actor');
}

function createPorts(runtime, Archmage) {
  const ports = {
    actor: getLocalActor(runtime),
    world: {},
    data: {},
    effects: {
      getRandom(actor) {
        requireLocalActor(runtime, actor);
        return runtime.state.game.prng;
      },
      getLog(actor) {
        requireLocalActor(runtime, actor);
        return runtime.rules.notifications.添加日志;
      },
      getNow(actor) {
        requireLocalActor(runtime, actor);
        return createRuntimeDateNowReader(runtime);
      },
    },
    entity: {
      getPositionLegal(actor, monster) {
        requireLocalActor(runtime, actor);
        return monster.位置合法;
      },
      getRestoreBackground(actor, monster) {
        requireLocalActor(runtime, actor);
        return monster.恢复背景类型;
      },
      getSaveNewPosition(actor, monster) {
        requireLocalActor(runtime, actor);
        return monster.保存新位置类型;
      },
      getTerrainEffect(actor, monster) {
        requireLocalActor(runtime, actor);
        return monster.处理地形效果;
      },
    },
    dispatch: {
      isBuiltInTeleport(actor, monster, method) {
        requireLocalActor(runtime, actor);
        return method === Archmage.prototype.传送术;
      },
    },
  };

  Object.defineProperties(ports.world, {
    dungeon: { get: () => runtime.state.world.地牢 },
    dungeonSize: { get: () => runtime.state.world.地牢大小 },
    roomMap: { get: () => runtime.state.world.房间地图 },
    visitedRooms: { get: () => getMonsterVisitedRooms(runtime) },
    monsterAnimations: { get: () => runtime.state.world.怪物动画状态 },
  });
  Object.defineProperty(ports.data, 'cellTypes', {
    value: {
      get wall() {
        return runtime.data.单元格类型.墙壁;
      },
      get lockedDoor() {
        return runtime.data.单元格类型.上锁的门;
      },
      get monster() {
        return runtime.data.单元格类型.怪物;
      },
    },
  });
  return ports;
}

/** Local compatibility assembly only; it authorizes no remote actor provider. */
export function getLocalMonsterArchmageTeleportPorts(runtime, actor, Archmage) {
  requireLocalActor(runtime, actor);
  if (!localPorts.has(runtime)) localPorts.set(runtime, createPorts(runtime, Archmage));
  return localPorts.get(runtime);
}
