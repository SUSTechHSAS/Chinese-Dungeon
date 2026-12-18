import { enterSpecialRoom } from '../features/weather/special-room-entry.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { runActorInventoryOperation } from './player-items.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { markLocalIlluminationStale } from './lighting.js';

const localPorts = new WeakMap();

function getPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const world = {};
    Object.defineProperties(world, {
      roomMap: { get: () => runtime.state.world.房间地图 },
      rooms: { get: () => runtime.state.world.房间列表 },
      currentFloor: { get: () => runtime.state.world.当前层数 },
    });
    const types = {
      getTreasureRing: () => runtime.types.寻宝戒指,
    };
    const effects = {
      getConnectSpecialRoom: () => runtime.rules.rooms.连接特殊房间,
      getGenerateWalls: () => runtime.rules.rooms.生成墙壁,
      getDestroyItem: () => runtime.rules.inventory.处理销毁物品,
      getDraw: () => runtime.rules.renderer.绘制,
    };
    localPorts.set(runtime, { world, types, effects });
  }
  return localPorts.get(runtime);
}

function resolveLocalActor(runtime, actor) {
  const localActor = getLocalActor(runtime);
  if (actor === undefined) return localActor;
  if (actor !== localActor) throw new TypeError('Special-room entry only supports the current local actor');
  return actor;
}

/** Explicit actor entry used by application/player-operation chains. */
export function enterSpecialRoomWithRuntime(runtime, actor, x, y) {
  return enterSpecialRoom(resolveLocalActor(runtime, actor), x, y, getPorts(runtime));
}

/** Named compatibility adapter for existing no-actor rule callers. */
export function enterSpecialRoomFromLegacyWithRuntime(runtime, x, y, actor) {
  return enterSpecialRoomWithRuntime(runtime, actor, x, y);
}

/** The same hidden-room entry rule, with the physical visitor's inventory instead of the observer. */
export function enterWorldActorSpecialRoom(runtime, actor, x, y) {
  if (runtime.disposed || runtime.state.network?.联机模式 || !isWorldActor(runtime, actor)) return false;
  const state = runtime.state,
    world = state.world,
    dungeon = world.地牢,
    roomMap = world.房间地图,
    rooms = world.房间列表,
    floor = world.当前层数,
    epoch = getWorldFloorEpoch(runtime),
    directory = runtime.players,
    position = actor.position,
    inventory = actor.inventory,
    types = runtime.types,
    Ring = types.寻宝戒指,
    rules = runtime.rules;
  const roomId = roomMap[y]?.[x],
    room = rooms.find((candidate) => candidate.id == roomId);
  if (!room || room.已连接 || room.类型?.slice(0, 2) !== '隐藏') return false;
  const expired = new TypeError('Native hidden-room visitor or floor changed');
  const current = () =>
    !runtime.disposed &&
    runtime.state === state &&
    !state.network?.联机模式 &&
    state.world === world &&
    world.地牢 === dungeon &&
    world.房间地图 === roomMap &&
    world.房间列表 === rooms &&
    world.当前层数 === floor &&
    getWorldFloorEpoch(runtime) === epoch &&
    roomMap[y]?.[x] === roomId &&
    rooms.includes(room) &&
    runtime.players === directory &&
    directory.has(actor.id) &&
    directory.require(actor.id) === actor &&
    isWorldActor(runtime, actor) &&
    actor.position === position &&
    position.x === x &&
    position.y === y &&
    actor.inventory === inventory &&
    runtime.types === types &&
    types.寻宝戒指 === Ring &&
    runtime.rules === rules;
  const checked =
    (callback) =>
    (...args) => {
      if (!current()) throw expired;
      const value = Reflect.apply(callback, undefined, args);
      if (!current()) throw expired;
      return value;
    };
  if (!current()) return false;
  try {
    enterSpecialRoom(actor, x, y, {
      world: { roomMap, rooms, currentFloor: floor },
      types: { getTreasureRing: () => Ring },
      effects: {
        getConnectSpecialRoom: () => checked(rules.rooms.连接特殊房间),
        getGenerateWalls: () => checked(rules.rooms.生成墙壁),
        getDestroyItem: () =>
          checked((id, direct, selected) => {
            if (selected !== actor) throw expired;
            return runActorInventoryOperation(runtime, actor, 'destroyItem', id, direct);
          }),
        getDraw: () =>
          checked(() => {
            markLocalIlluminationStale(runtime);
            return Reflect.apply(rules.renderer.绘制, undefined, []);
          }),
      },
    });
    return true;
  } catch (error) {
    if (error === expired) return false;
    throw error;
  }
}
