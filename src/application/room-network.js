import {
  addExtraCorridors,
  connectRooms,
  findRoomEntrances,
  generateCorridor,
} from '../features/world/room-connectivity.js';
import {
  generateWalls,
  isRoomRegionAvailable,
  isWithinAnyRoom,
  placeRoom,
  updateRoomWalls,
} from '../features/world/room-geometry.js';
import { chooseOneWayDirection, placeRoomDoor } from '../features/world/room-doors.js';

const portsByRuntime = new WeakMap();

function liveState(runtime, entries) {
  const state = {};
  for (const [name, field] of Object.entries(entries)) {
    Object.defineProperty(state, name, {
      enumerable: true,
      get: () => runtime.state.world[field],
      set: (value) => {
        runtime.state.world[field] = value;
      },
    });
  }
  return state;
}

function liveSelectors(runtime, entries) {
  const selectors = {};
  for (const [name, select] of Object.entries(entries)) {
    Object.defineProperty(selectors, name, { enumerable: true, get: () => select(runtime) });
  }
  return selectors;
}

function createPorts(runtime) {
  return {
    world: liveState(runtime, {
      dungeonSize: '地牢大小',
      dungeon: '地牢',
      roomMap: '房间地图',
      roomList: '房间列表',
    }),
    cellTypes: liveSelectors(runtime, {
      wall: (current) => current.data.单元格类型.墙壁,
      room: (current) => current.data.单元格类型.房间,
      corridor: (current) => current.data.单元格类型.走廊,
      door: (current) => current.data.单元格类型.门,
      lockedDoor: (current) => current.data.单元格类型.上锁的门,
    }),
    types: liveSelectors(runtime, {
      door: (current) => current.types.门,
    }),
    rules: {
      getFindRoomEntrances: () => runtime.rules.rooms.寻找房间入口,
      getConnectRooms: () => runtime.rules.rooms.连接房间,
      getGenerateCorridor: () => runtime.rules.rooms.生成走廊,
      getPlaceDoor: () => runtime.rules.rooms.放置门,
    },
    random() {
      return Reflect.apply(runtime.state.game.prng, undefined, []);
    },
    get console() {
      return runtime.platform.console;
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function isRoomRegionAvailableWithRuntime(runtime, x, y, width, height) {
  return isRoomRegionAvailable(getPorts(runtime), x, y, width, height);
}

export function placeRoomWithRuntime(runtime, room) {
  return placeRoom(getPorts(runtime), room);
}

export function updateRoomWallsWithRuntime(runtime, room) {
  return updateRoomWalls(getPorts(runtime), room);
}

export function findRoomEntrancesWithRuntime(runtime, room, avoidDirection) {
  return findRoomEntrances(getPorts(runtime), room, avoidDirection);
}

export function connectRoomsWithRuntime(runtime, roomA, roomB, attempt) {
  return connectRooms(getPorts(runtime), roomA, roomB, attempt);
}

export function generateCorridorWithRuntime(runtime, path) {
  return generateCorridor(getPorts(runtime), path);
}

export function addExtraCorridorsWithRuntime(runtime, roomList, count, connectedPairs) {
  return addExtraCorridors(getPorts(runtime), roomList, count, connectedPairs);
}

export function generateWallsWithRuntime(runtime) {
  return generateWalls(getPorts(runtime));
}

export function isWithinAnyRoomWithRuntime(runtime, x, y) {
  return isWithinAnyRoom(getPorts(runtime), x, y);
}

export function placeRoomDoorWithRuntime(runtime, x, y, room) {
  return placeRoomDoor(getPorts(runtime), x, y, room);
}

export function chooseOneWayDirectionWithRuntime(runtime, doorCell) {
  return chooseOneWayDirection(getPorts(runtime), doorCell);
}
