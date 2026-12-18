import { generateKeys, processLockedDoors } from '../features/world/locked-room-generation.js';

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
    legacyReceiver: runtime.compat.thisValue(undefined),
    world: liveSelectors(runtime, {
      currentFloor: (current) => current.state.world.当前层数,
      dungeonSize: (current) => current.state.world.地牢大小,
      dungeon: (current) => current.state.world.地牢,
      roomList: (current) => current.state.world.房间列表,
      lockedRooms: (current) => current.state.world.上锁房间列表,
      doorInstances: (current) => current.state.world.门实例列表,
    }),
    data: liveSelectors(runtime, {
      colors: (current) => current.data.颜色表,
    }),
    cellTypes: liveSelectors(runtime, {
      door: (current) => current.data.单元格类型.门,
      lockedDoor: (current) => current.data.单元格类型.上锁的门,
    }),
    types: liveSelectors(runtime, {
      key: (current) => current.types.钥匙,
    }),
    placement: liveSelectors(runtime, {
      placeItemInRoom: (current) => current.rules.placement.放置物品到房间,
    }),
    random() {
      return Reflect.apply(runtime.state.game.prng, this.legacyReceiver, []);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function processLockedDoorsWithRuntime(runtime) {
  return processLockedDoors(getPorts(runtime));
}

export function generateKeysWithRuntime(runtime) {
  return generateKeys(getPorts(runtime));
}
